import { createHash } from "node:crypto";
import type { BuiltinLedger } from "../src/game/builtinTextureIndex";
import { BUILTIN_MAPS } from "../src/game/builtinTextureIndex";
import type { TextureSetPaths } from "../src/render/textureSets";

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, item]) => [key, stable(item)]));
}

export function builtinTextureHash(definition: TextureSetPaths, tuning: unknown, read: (path: string) => Uint8Array): string {
  return builtinHash({ definition, tuning }, BUILTIN_MAPS.flatMap(role => definition[role] ?? []), read);
}

export function builtinHash(definition: unknown, files: readonly string[], read: (path: string) => Uint8Array): string {
  const hash = createHash("sha256");
  hash.update(JSON.stringify(stable(definition)));
  for (const path of files) hash.update(createHash("sha256").update(read(path)).digest());
  return hash.digest("hex");
}

export function updateBuiltinLedger(
  hashes: Record<string, string>, previous: BuiltinLedger, changedAt: string,
): BuiltinLedger {
  return Object.fromEntries(Object.keys(hashes).sort().map(id => {
    const hash = hashes[id];
    return [id, previous[id]?.hash === hash ? previous[id] : { hash, changedAt }];
  }));
}
