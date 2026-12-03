import { bundledDialogueId } from "./dialogueCatalogCore";
import { commonFile, commonLedgerKey, useWorldStory, type CommonBaseline } from "./commonRevisions";
import type { BuiltinLedger } from "./builtinTextureIndex";
import ledgerJson from "./builtinLedger.json";
import { bundledDialogueRevisions, bundledShopRevisions, bundledStoryRevisions } from "./sharedBuiltins";
import { parseShop, type ShopDef } from "./shop";
import type { CommonKind } from "./sharedContent";
import type { WorldId } from "./worlds";

const ledger: BuiltinLedger = ledgerJson;
const dialogueFiles = import.meta.glob<string>("../dialogues/*.twee", { query: "?raw", import: "default", eager: true });
const shopFiles = import.meta.glob<unknown>("../shops/*.json", { import: "default", eager: true });
const storyFiles = import.meta.glob<string>("../story/*.twee", { query: "?raw", import: "default", eager: true });
const worldFiles = import.meta.glob<string>("../story/published/*/*.twee", { query: "?raw", import: "default", eager: true });

export const repoDialogues = new Map(Object.entries(dialogueFiles).map(([file, twee]) => [bundledDialogueId(file), twee]));
export const repoShops = new Map<string, ShopDef>();
const shopPaths = new Map<string, string>();
for (const [file, raw] of Object.entries(shopFiles)) {
  const shop = parseShop(raw, bundledDialogueId(file));
  if (!shop) continue;
  repoShops.set(shop.id, shop);
  shopPaths.set(shop.id, file.replace(/^\.\./, "src"));
}
export const repoStories = new Map(Object.entries(storyFiles).map(([file, twee]) => [bundledDialogueId(file), twee]));

export function worldStoryFiles(world: WorldId) {
  return Object.fromEntries(Object.entries(worldFiles).filter(([file]) => file.startsWith(`../story/published/${world}/`)));
}

const entryFor = (file: string) => ledger[commonLedgerKey(file)];

export function usesWorldStory(world: WorldId, id: string) {
  const file = commonFile("story", id, world);
  return Object.hasOwn(worldFiles, file.replace(/^src/, "..")) &&
    useWorldStory(entryFor(commonFile("story", id)), entryFor(file));
}

export function commonBaseline(kind: CommonKind, id: string, world?: WorldId): CommonBaseline | undefined {
  if (kind === "shop" || kind === "dialogue") {
    const file = kind === "shop" ? shopPaths.get(id) : repoDialogues.has(id) ? commonFile(kind, id) : undefined;
    if (!file) return;
    const revisions = kind === "shop" ? bundledShopRevisions : bundledDialogueRevisions;
    return { entry: entryFor(file), rev: Object.hasOwn(revisions, id) ? revisions[id] : undefined };
  }
  const repo = repoStories.has(id) ? entryFor(commonFile(kind, id)) : undefined;
  if (world) {
    const file = commonFile(kind, id, world);
    const revisions = bundledStoryRevisions[world];
    const rev = revisions && Object.hasOwn(revisions, id) ? revisions[id] : undefined;
    const packaged = entryFor(file);
    if (usesWorldStory(world, id)) return { entry: packaged, rev };
  }
  return repo && { entry: repo };
}

export function commonRepoBuiltin(kind: CommonKind, id: string, world?: WorldId): boolean {
  if (kind === "story" && repoStories.has(id)) return true;
  const base = commonBaseline(kind, id, world);
  return !!base && (base.rev === undefined || base.entry?.storeOnly === false || base.entry?.repoEdited === true);
}
