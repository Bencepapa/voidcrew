import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { commonLedgerKey } from "../src/game/commonRevisions";
import { bundledDialogueId } from "../src/game/dialogueCatalogCore";
import { parseShop } from "../src/game/shop";
import type { WorldId } from "../src/game/worlds";
import type { BuiltinLedger, BuiltinLedgerEntry } from "../src/game/builtinTextureIndex";

export interface CommonTracked {
  dialogues?: Record<string, number>;
  shops?: Record<string, number>;
  stories?: Partial<Record<WorldId, Record<string, number>>>;
}

export const normalizeCommonText = (text: string) => text.replace(/\r\n?/g, "\n");
export const commonFileHash = (text: string) => createHash("sha256").update(normalizeCommonText(text)).digest("hex");

export function readCommonInventory(root: string, tracked: CommonTracked) {
  const entries = new Map<string, { file: string; hash: string; storeOnly: boolean; id?: string }>();
  function collect(dir: string, extension: string, revisions?: Record<string, number>, shops = false) {
    if (!existsSync(join(root, dir))) return;
    for (const name of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (!name.isFile() || !name.name.endsWith(extension)) continue;
      const file = dir + "/" + name.name;
      const raw = readFileSync(join(root, file), "utf8");
      const stem = bundledDialogueId(file);
      const id = shops ? parseShop(JSON.parse(raw.replace(/^\uFEFF/, "")), stem)?.id : stem;
      entries.set(commonLedgerKey(file), { file, id, hash: commonFileHash(raw), storeOnly: !!id && !!revisions && Object.hasOwn(revisions, id) });
    }
  }
  collect("src/dialogues", ".twee", tracked.dialogues);
  collect("src/shops", ".json", tracked.shops, true);
  collect("src/story", ".twee");
  for (const world of ["fantasy", "scifi"] as const) collect("src/story/published/" + world, ".twee", tracked.stories?.[world]);
  return entries;
}

export function commonLedgerUpdate(
  root: string, inventory: ReturnType<typeof readCommonInventory>, previous: BuiltinLedger, now: string,
) {
  const entries: BuiltinLedger = {};
  for (const [key, { file, hash, storeOnly }] of inventory) {
    const old = previous[key];
    if (old?.hash === hash) {
      entries[key] = old;
      continue;
    }
    const committed = old ? "" : execFileSync("git", ["log", "-1", "--format=%cI", "--", file], { cwd: root, encoding: "utf8" }).trim();
    entries[key] = { hash, changedAt: committed || now,
      ...(old ? { storeOnly: old.storeOnly ?? storeOnly, ...(storeOnly && { repoEdited: true }) } : { storeOnly }) };
  }
  return entries;
}

/** Missing or stale ledger data cannot safely date the contents on disk. */
export function commonDiskEntry(root: string, file: string, ledger: BuiltinLedger): BuiltinLedgerEntry | undefined {
  const entry = ledger[commonLedgerKey(file)];
  return entry?.hash === commonFileHash(readFileSync(join(root, file), "utf8")) ? entry : undefined;
}
