import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import type { BuiltinLedger } from "../src/game/builtinTextureIndex";
import type { TextureSetPaths } from "../src/render/textureSets";
import { builtinTextureHash, updateBuiltinLedger } from "./builtinLedgerHash";

const ledgerPath = "src/game/builtinLedger.json";

export async function readBuiltinHashes(root: string) {
  const bundle = await build({
    stdin: { resolveDir: root, contents: 'export { CODE_TEXTURE_SETS } from "./src/render/textureSets";' },
    bundle: true, format: "esm", platform: "node", write: false,
    define: { "import.meta.env": '{"BASE_URL":"/"}' },
  });
  const url = "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64");
  const { CODE_TEXTURE_SETS } = await import(url) as { CODE_TEXTURE_SETS: Record<string, TextureSetPaths> };
  const tuning = readJson(resolve(root, "src/render/textureTuning.json"));
  return Object.fromEntries(Object.entries(CODE_TEXTURE_SETS).map(([id, definition]) => [
    id, builtinTextureHash(definition, tuning[id], path => readFileSync(resolve(root, "public", "." + path))),
  ]));
}

const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
export const readBuiltinLedger = (root: string): BuiltinLedger => readJson(resolve(root, ledgerPath));

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const root = process.cwd();
  const target = resolve(root, ledgerPath);
  const previous = existsSync(target) ? readBuiltinLedger(root) : {};
  const changedAt = existsSync(target) ? new Date().toISOString() : "2026-12-03T00:00:00Z";
  const updated = updateBuiltinLedger(await readBuiltinHashes(root), previous, changedAt);
  writeFileSync(target, JSON.stringify(updated, null, 2) + "\n");
  console.log(`Built-in texture ledger: ${Object.keys(updated).length} entries.`);
}
