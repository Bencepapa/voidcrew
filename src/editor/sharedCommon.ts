import { assetIsRetired } from "./assetRetirements";
import { checkAssetPublication } from "./sharedAssetDeletion";
// Dialogue libraries and shops in the shared store (world-independent, append-only, JSON only):
//   common/dialogue/<id>/r<rev>/meta.json   { v, type, rev, definition: { name, twee } }
//   common/shop/<id>/r<rev>/meta.json       { v, type, rev, definition: ShopDef }
// Guests read them (loaded in the background by autoShared); editors publish. Pure parts: game/sharedContent.ts.
import { setSharedDialogues } from "../game/dialogueCatalog";
import { commonBaseline } from "../game/commonRepo";
import { readCommonRevision, type CommonDefinition, type CommonListEntry, type CommonRevision } from "../game/commonRevisions";
import type { ShopDef } from "../game/shop";
import { setSharedShops } from "../game/shopCatalog";
import { commonFolder, commonIdOk, commonMeta, COMMON_FOLDER, MAX_TWEE_CHARS, nextRevision, storyFolder, type CommonKind, type SharedDialogueDefinition } from "../game/sharedContent";
import { isStoryTwee } from "../game/story/storySources";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { recordPublishedStorySource, setPublishedStorySources, type PublishedStorySource } from "../story/load";
import { sharedConfigured, sharedToken, sharedUpload } from "./sharedAuth";
import { listSharedObjects, sharedAssetBase } from "./sharedTextures";

function readLatest<K extends CommonKind>(kind: K, id: string, folder: string, names: readonly CommonListEntry[], init?: RequestInit, world?: WorldId) {
  return readCommonRevision(kind, id, names, async rev => {
    const response = await fetch(`${sharedAssetBase()}${folder}/r${rev}/meta.json`, init);
    if (response.status === 400 || response.status === 404) return;
    if (!response.ok) throw new Error(`${kind}: HTTP ${response.status}`);
    return response.json().catch(() => null);
  }, commonBaseline(kind, id, world), async rev =>
    (await listSharedObjects(`${folder}/r${rev}`, init)).find(row => row.name === "meta.json")?.created_at);
}

async function loadAll<K extends CommonKind>(kind: K, init?: RequestInit, world?: WorldId, skip?: string) {
  const prefix = world ? storyFolder(world) : `${COMMON_FOLDER}/${kind}`;
  const folders = (await listSharedObjects(prefix, init)).filter(({ name }) => commonIdOk(name));
  const rows = await Promise.all(folders.map(async ({ name: id }) => {
    if (id === skip || (kind !== "story" && assetIsRetired({ kind, id }))) return;
    const folder = `${prefix}/${id}`;
    const revision = await readLatest(kind, id, folder, await listSharedObjects(folder, init), init, world);
    if (revision) return [id, revision] as const;
  }));
  return new Map(rows.filter(row => row !== undefined));
}

async function uploadCommon(kind: CommonKind, folder: string, rev: number, definition: object) {
  const publishedAt = new Date().toISOString();
  await sharedUpload(`/storage/v1/object/void-textures/${folder}/r${rev}/meta.json`, JSON.stringify(commonMeta(kind, rev, definition, publishedAt)), "application/json");
  return { rev, publishedAt };
}

async function publish(kind: CommonKind, id: string, definition: object) {
  if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
  if (!commonIdOk(id)) throw new Error(t("dialogue.publishBadId"));
  await checkAssetPublication({ kind, id });
  const folder = commonFolder(kind, id);
  const rev = nextRevision(await listSharedObjects(folder));
  return uploadCommon(kind, folder, rev, definition);
}

type Published<K extends CommonKind> = CommonRevision & { definition: CommonDefinition<K> };
let dialogues = new Map<string, Published<"dialogue">>();
let shops = new Map<string, Published<"shop">>();
let loadedDialogues = 0;
let loadedShops = 0;
const storyRequests = new Map<WorldId, number>();
const nextStoryRequest = (world: WorldId) => {
  const number = (storyRequests.get(world) ?? 0) + 1;
  storyRequests.set(world, number);
  return number;
};
const storyRows = (rows: Map<string, Published<"story">>): PublishedStorySource[] =>
  [...rows].map(([id, { rev, definition }]) => ({ id, rev, ...definition }));

export async function loadSharedStories(world: WorldId, init?: RequestInit) {
  if (!sharedConfigured) return;
  const request = nextStoryRequest(world);
  const rows = await loadAll("story", init, world);
  if (!init?.signal?.aborted && request === storyRequests.get(world)) setPublishedStorySources(world, storyRows(rows));
}

export const getSharedDialogueSources = () => [...dialogues].filter(([id]) => !assetIsRetired({ kind: "dialogue", id }))
  .map(([id, { rev, definition }]) => ({ id, rev, ...definition }));
export const getSharedShopRevision = (id: string) => assetIsRetired({ kind: "shop", id }) ? undefined : shops.get(id)?.rev;
export const getSharedShop = (id: string) => assetIsRetired({ kind: "shop", id }) ? undefined : shops.get(id)?.definition;
const installDialogues = () => setSharedDialogues(getSharedDialogueSources());
const installShops = () => setSharedShops(new Map([...shops].map(([id, { definition }]) => [id, definition])));

export async function loadSharedDialogues(init?: RequestInit) {
  if (!sharedConfigured) return;
  const request = ++loadedDialogues;
  const rows = await loadAll("dialogue", init);
  if (init?.signal?.aborted || request !== loadedDialogues) return;
  dialogues = rows;
  installDialogues();
}

export async function loadSharedShops(init?: RequestInit) {
  if (!sharedConfigured) return;
  const request = ++loadedShops;
  const rows = await loadAll("shop", init);
  if (init?.signal?.aborted || request !== loadedShops) return;
  shops = rows;
  installShops();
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
    const [names, rows] = await Promise.all([listSharedObjects(folder, init), loadAll("story", init, story.world, id)]);
    const previous = await readLatest("story", id, folder, names, init, story.world);
    if (!story.check(storyRows(rows), previous?.definition)) return;
    const rev = nextRevision(names);
    await uploadCommon("story", folder, rev, { name, twee });
    // Re-read the world after the write so independent publications are picked up too.
    nextStoryRequest(story.world);
    recordPublishedStorySource(story.world, { id, name, twee, rev });
    void loadSharedStories(story.world).catch(error => console.warn("[story] Shared refresh failed", error));
    return rev;
  }
  const definition = { name, twee };
  const revision = await publish("dialogue", id, definition);
  dialogues.set(id, { ...revision, definition });
  loadedDialogues++;
  installDialogues();
  return revision.rev;
}

/** Publishes a shop as the next revision of its id. */
export async function publishShop(shop: ShopDef) {
  const revision = await publish("shop", shop.id, shop);
  shops.set(shop.id, { ...revision, definition: shop });
  loadedShops++;
  installShops();
  return revision.rev;
}
