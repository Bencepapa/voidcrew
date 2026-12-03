import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { commonDiskEntry, commonFileHash, normalizeCommonText, readCommonInventory, type CommonTracked } from "./builtinCommonInventory";
import { ledgerPath } from "./builtinLedger";
import { commonFile, commonLedgerKey, readCommonRevision, useWorldStory, type CommonListEntry } from "../src/game/commonRevisions";
import { COMMON_FOLDER, commonIdOk, storyFolder, type CommonKind } from "../src/game/sharedContent";
import type { BuiltinLedger } from "../src/game/builtinTextureIndex";
import type { WorldId } from "../src/game/worlds";

interface PullCommonOptions {
  root: string;
  catalog: CommonTracked;
  ledger: BuiltinLedger;
  dryRun: boolean;
  list(prefix: string): Promise<CommonListEntry[]>;
  getMeta(folder: string, rev: number): Promise<unknown>;
  retired(kind: CommonKind, id: string, world?: WorldId): boolean;
  saveCatalog(): Promise<void>;
}

export async function pullCommonFiles(options: PullCommonOptions, worlds: readonly WorldId[]) {
  const { root, catalog, ledger, dryRun, list, getMeta, retired, saveCatalog } = options;
  const shopPaths = new Map([...readCommonInventory(root, catalog).values()]
    .filter(({ file }) => file.startsWith("src/shops/")).map(({ id, file }) => [id, file]));

  async function pull(kind: CommonKind, tracked: Record<string, number>, world?: WorldId) {
    const prefix = world ? storyFolder(world) : `${COMMON_FOLDER}/${kind}`;
    for (const { name: id } of await list(prefix)) {
      if (!commonIdOk(id) || retired(kind, id, world)) continue;
      const file = (kind === "shop" ? shopPaths.get(id) : undefined) ?? commonFile(kind, id, world);
      const target = join(root, file);
      const exists = existsSync(target);
      const entry = exists ? commonDiskEntry(root, file, ledger) : undefined;
      const storyRepoFile = world ? commonFile("story", id) : undefined;
      const hasStoryRepo = !!storyRepoFile && existsSync(join(root, storyRepoFile));
      const storyRepo = hasStoryRepo ? commonDiskEntry(root, storyRepoFile, ledger) : undefined;
      if (exists && !entry || hasStoryRepo && !storyRepo) {
        console.warn(`Kept ${file}; missing or stale ledger data. Run npm run builtin:ledger before pulling.`);
        continue;
      }
      const bundledRev = exists && Object.hasOwn(tracked, id) ? tracked[id] : undefined;
      const base = useWorldStory(storyRepo, entry) ? { entry, rev: bundledRev } : { entry: storyRepo };
      const folder = `${prefix}/${id}`;
      const revision = await readCommonRevision(kind, id, await list(folder), rev => getMeta(folder, rev), base,
        async rev => (await list(`${folder}/r${rev}`)).find(row => row.name === "meta.json")?.created_at);
      if (!revision) continue;
      const handMade = !!base.entry && (base.rev === undefined || base.entry.repoEdited === true);
      if (handMade) {
        console.warn(`${dryRun ? "Would replace" : "Replacing"} hand-made ${kind} ${id} in ${world ?? "the repo"} with published r${revision.rev}.`);
      }
      if (dryRun) { console.log(`Would bundle ${kind} ${id} (r${revision.rev}).`); continue; }
      const { definition } = revision;
      const text = "twee" in definition ? normalizeCommonText(definition.twee).replace(/\n*$/, "\n") : JSON.stringify(definition, null, 2) + "\n";
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, text);
      ledger[commonLedgerKey(file)] = {
        hash: commonFileHash(text),
        changedAt: revision.publishedAt ?? new Date().toISOString(),
        storeOnly: base.entry ? base.entry.storeOnly ?? false : true,
      };
      Object.defineProperty(tracked, id, { value: revision.rev, enumerable: true, writable: true, configurable: true });
      await writeFile(join(root, ledgerPath), JSON.stringify(ledger, null, 2) + "\n");
      await saveCatalog();
      console.log(`Bundled ${world ? world + " " : ""}${kind} ${id} (r${revision.rev}).`);
    }
  }

  await pull("dialogue", catalog.dialogues ??= {});
  await pull("shop", catalog.shops ??= {});
  for (const world of worlds) await pull("story", (catalog.stories ??= {})[world] ??= {}, world);
}
