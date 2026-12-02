import { assetIsRetired } from "./assetRetirements";
import { checkAssetPublication } from "./sharedAssetDeletion";
// Dialogue libraries and shops in the shared store (world-independent, append-only, JSON only):
//   common/dialogue/<id>/r<rev>/meta.json   { v, type, rev, definition: { name, twee } }
//   common/shop/<id>/r<rev>/meta.json       { v, type, rev, definition: ShopDef }
// Guests read them (loaded in the background by autoShared); editors publish. Pure parts: game/sharedContent.ts.
import { setSharedDialogues } from "../game/dialogueCatalog";
import type { DialogueSource } from "../game/dialogueCatalogCore";
import type { ShopDef } from "../game/shop";
import { getSharedShops, setSharedShops } from "../game/shopCatalog";
import { commonFolder, commonIdOk, commonMeta, COMMON_FOLDER, MAX_TWEE_CHARS, nextRevision, readCommonDefinition, revisionNumbers, storyFolder, type CommonKind, type SharedDialogueDefinition } from "../game/sharedContent";
import { isStoryTwee } from "../game/story/storySources";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { recordPublishedStorySource, setPublishedStorySources, type PublishedStorySource } from "../story/load";
import { sharedConfigured, sharedToken, sharedUpload } from "./sharedAuth";
import { listSharedObjects, sharedAssetBase } from "./sharedTextures";

type Definition<K extends CommonKind> = { dialogue: SharedDialogueDefinition; shop: ShopDef; story: SharedDialogueDefinition }[K];

async function readLatest<K extends CommonKind>(kind: K, id: string, folder: string, names: readonly { name: string }[], init?: RequestInit) {
  for (const rev of revisionNumbers(names)) {
    const response = await fetch(`${sharedAssetBase()}${folder}/r${rev}/meta.json`, init);
    if (response.status === 400 || response.status === 404) continue;
    if (!response.ok) throw new Error(`${kind}: HTTP ${response.status}`);
    const definition = readCommonDefinition(kind, await response.json().catch(() => null), id);
    if (definition && (kind !== "story" || ("twee" in definition && isStoryTwee(definition.twee)))) return definition as Definition<K>;
  }
}

async function loadAll<K extends CommonKind>(kind: K, init?: RequestInit, prefix = `${COMMON_FOLDER}/${kind}`, skip?: string): Promise<Map<string, Definition<K>>> {
  const folders = (await listSharedObjects(prefix, init)).filter(({ name }) => commonIdOk(name));
  const rows = await Promise.all(folders.map(async ({ name: id }) => {
    if (id === skip || (kind !== "story" && assetIsRetired({ kind, id }))) return;
    const folder = `${prefix}/${id}`;
    const definition = await readLatest(kind, id, folder, await listSharedObjects(folder, init), init);
    if (definition) return [id, definition] as const;
  }));
  return new Map(rows.filter(row => row !== undefined));
}

async function publish(kind: CommonKind, id: string, definition: object) {
  if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
  if (!commonIdOk(id)) throw new Error(t("dialogue.publishBadId"));
  await checkAssetPublication({ kind, id });
  const folder = commonFolder(kind, id);
  const rev = nextRevision(await listSharedObjects(folder));
  await sharedUpload(`/storage/v1/object/void-textures/${folder}/r${rev}/meta.json`, JSON.stringify(commonMeta(kind, rev, definition)), "application/json");
  return rev;
}

let dialogues = new Map<string, DialogueSource>();
let loadedDialogues = 0;
const storyRequests = new Map<WorldId, number>();
const nextStoryRequest = (world: WorldId) => {
  const number = (storyRequests.get(world) ?? 0) + 1;
  storyRequests.set(world, number);
  return number;
};
const storyRows = (rows: Map<string, SharedDialogueDefinition>): PublishedStorySource[] =>
  [...rows].filter(([, { twee }]) => isStoryTwee(twee)).map(([id, definition]) => ({ id, ...definition }));

export async function loadSharedStories(world: WorldId, init?: RequestInit) {
  if (!sharedConfigured) return;
  const request = nextStoryRequest(world);
  const rows = await loadAll("story", init, storyFolder(world));
  if (!init?.signal?.aborted && request === storyRequests.get(world)) setPublishedStorySources(world, storyRows(rows));
}

export const getSharedDialogueSources = () => [...dialogues.values()].filter(({ id }) => !assetIsRetired({ kind: "dialogue", id }));

export async function loadSharedDialogues(init?: RequestInit) {
  if (!sharedConfigured) return;
  const request = ++loadedDialogues;
  const rows = await loadAll("dialogue", init);
  if (init?.signal?.aborted || request !== loadedDialogues) return;
  dialogues = new Map([...rows].map(([id, { twee }]) => [id, { id, twee }]));
  setSharedDialogues([...dialogues.values()]);
}

export async function loadSharedShops(init?: RequestInit) {
  if (!sharedConfigured) return;
  const rows = await loadAll("shop", init);
  if (!init?.signal?.aborted) setSharedShops(rows);
}

interface StoryPublish {
  world: WorldId;
  check: (sources: readonly PublishedStorySource[], previous?: SharedDialogueDefinition) => boolean;
}

/** Publishes a Twee file as the next revision of its id, in its dialect's folder. */
export async function publishDialogue(id: string, name: string, twee: string, story?: StoryPublish) {
  if (isStoryTwee(twee)) {
    if (!story) throw new Error(t("story.publishWorld"));
    if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
    if (!commonIdOk(id)) throw new Error(t("dialogue.publishBadId"));
    if (twee.length > MAX_TWEE_CHARS) throw new Error(t("story.fileTooLarge"));
    await checkAssetPublication({ kind: "story", world: story.world, id });
    const prefix = storyFolder(story.world);
    const folder = `${prefix}/${id}`;
    const init = { cache: "no-store" } as const;
    const [names, rows] = await Promise.all([listSharedObjects(folder, init), loadAll("story", init, prefix, id)]);
    const previous = await readLatest("story", id, folder, names, init);
    if (!story.check(storyRows(rows), previous)) return;
    const rev = nextRevision(names);
    await sharedUpload(`/storage/v1/object/void-textures/${folder}/r${rev}/meta.json`, JSON.stringify(commonMeta("story", rev, { name, twee })), "application/json");
    // Re-read the world after the write so independent publications are picked up too.
    nextStoryRequest(story.world);
    recordPublishedStorySource(story.world, { id, name, twee });
    void loadSharedStories(story.world).catch(error => console.warn("[story] Shared refresh failed", error));
    return rev;
  }
  const rev = await publish("dialogue", id, { name, twee });
  dialogues = new Map(dialogues).set(id, { id, twee });
  loadedDialogues++;
  setSharedDialogues([...dialogues.values()]);
  return rev;
}

/** Publishes a shop as the next revision of its id. (No editor UI yet: shop editing is H4b.) */
export async function publishShop(shop: ShopDef) {
  const rev = await publish("shop", shop.id, shop);
  // (the store is not listed again: the shop goes into the shared layer)
  setSharedShops(new Map(getSharedShops()).set(shop.id, shop));
  return rev;
}
