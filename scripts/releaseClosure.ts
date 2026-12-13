import { propAttachmentAssetRefs } from "../src/game/builtinPropAppearance";
import { actorAttachmentAssetRefs } from "../src/game/actorAttachmentFields";
import { readActorAttachments } from "../src/game/actorAttachments";
import { readPropAttachments } from "../src/game/propAttachments";
import { propSets } from "../src/render/viewport/propModelInputs";
import { retextured } from "../src/render/viewport/propRetexture";
import type { PropType } from "../src/game/props";
import type { WorldId } from "../src/game/worlds";
import { propSwitchSprite, readSwitchSprite, resolveSwitchSprite, switchSpriteIds } from "../src/game/switchSprite";

export type Ref = { kind: string; id: string; depth?: boolean; texture?: string };
export type ReleaseAsset = Ref & {
  world?: WorldId;
  data?: unknown;
  refs?: Ref[];
  prop?: PropType;
  paths?: string[];
};
export type ReleaseMap = { id: string; world: WorldId; rev: number | null; data: unknown; refs?: Ref[]; links?: string[] };
type Reason = "start" | "link" | "story" | "keep-all";
export const assetKey = ({ kind, id }: Ref) => kind + ":" + id;
export const isDepthFile = (name: string) => /(?:^|[/.])(?:depth|height|relief)\.[^/]+$/i.test(name);
export const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

const assetFields: Record<string, string> = {
  actor: "actor", npc: "actor", sheet: "actorSheet", prop: "prop", decal: "decal",
  item: "item", sample: "sound", sound: "sound", library: "dialogue", dialogue: "dialogue",
  shop: "shop", portrait: "portrait", image: "image", loadingImage: "image", sky: "sky",
  sprite: "particle", loot: "lootTable", container: "lootTable",
  texture: "texture", textureB: "texture", leaf: "texture", frame: "texture",
  leafTexture: "texture", frameTexture: "texture",
  model: "model", models: "model", variant: "prop", variants: "prop", lod: "model", lods: "model",
};
const linkFields = new Set(["lift", "lifts", "exit", "exits", "stairs", "door", "doors", "link", "links",
  "mapLink", "mapLinks", "transition", "transitions"]);
const targetFields = new Set(["to", "target", "destination", "map", "mapId", "toMap", "nextMap", "targetMap", "destinationMap"]);
const textureSlots = new Set(["wall", "accent", "floor", "ceiling", "door", "liftDoor", "doorFrame", "window"]);
const storyFields = new Set(["action", "command", "commands", "do", "effect", "effects", "event", "events",
  "interaction", "script", "story", "terminals", "text", "triggers", "when"]);

const words = (value: string) => value.match(/[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*/gu) ?? [];
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

export function releaseClosure(input: {
  world: WorldId;
  startMap: string;
  maps: ReleaseMap[];
  assets: ReleaseAsset[];
  story?: string[];
  keepAll?: boolean;
}) {
  const availableMaps = new Map(input.maps.filter(m => m.world === input.world).map(m => [m.id, m]));
  const availableAssets = new Map(input.assets.filter(a => !a.world || a.world === input.world).map(a => [assetKey(a), a]));
  const includedMaps = new Map<string, ReleaseMap & { why: Reason }>();
  const includedAssets = new Map<string, ReleaseAsset>();
  const depth = new Set<string>();
  const mapQueue: ReleaseMap[] = [];
  const assetQueue: ReleaseAsset[] = [];
  const propUses = new Set<string>();
  const textAssets = new Map<string, Ref[]>();
  const pathAssets = new Map<string, Ref>();
  for (const asset of availableAssets.values()) {
    const matches = textAssets.get(asset.id) ?? [];
    matches.push({ kind: asset.kind, id: asset.id, depth: asset.kind === "texture" });
    textAssets.set(asset.id, matches);
    for (const file of asset.paths ?? []) {
      pathAssets.set(file.replace(/^public\//, ""), { kind: asset.kind, id: asset.id, depth: isDepthFile(file) });
    }
  }
  const includeMap = (id: string, why: Reason) => {
    const map = availableMaps.get(id);
    if (!map || includedMaps.has(id)) return;
    includedMaps.set(id, { ...map, why });
    mapQueue.push(map);
  };
  function include(ref: Ref) {
    const key = assetKey(ref);
    const asset = availableAssets.get(key);
    if (!asset) return;
    if (ref.depth) depth.add(key);
    if (!includedAssets.has(key)) {
      includedAssets.set(key, asset);
      assetQueue.push(asset);
    }
    if (!asset.prop) return;
    const use = JSON.stringify([key, ref.texture]);
    if (propUses.has(use)) return;
    propUses.add(use);
    const type = retextured(asset.prop, ref.texture, id => availableAssets.has("texture:" + id));
    const sets = propSets(type, "");
    if (type.kind === "prism" && type.textureB) sets.push(type.textureB);
    if (type.kind === "roof" && type.texture) sets.push(type.texture);
    if (type.kind === "fence") {
      include({ kind: "prop", id: "fence_edge" });
      if (ref.texture) sets.push(ref.texture);
    }
    const needsDepth = type.kind !== "billboard" && type.kind !== "roof" && type.kind !== "operable";
    for (const id of sets) include({ kind: "texture", id, depth: needsDepth });
    for (const id of switchSpriteIds(propSwitchSprite(type))) named("image", id);
    if (type.kind === "billboard") {
      for (const { kind, id } of propAttachmentAssetRefs(readPropAttachments(type.attachments))) named(kind, id);
    }
  }
  function named(kind: string, id: string, needsDepth = false, override?: string) {
    include({ kind, id, depth: needsDepth, texture: override });
    if (kind === "image") include({ kind: "portrait", id });
    if (["portrait", "sky", "decal", "item"].includes(kind)) {
      const image = availableAssets.get("image:" + id);
      if (image) include({ kind: "image", id, depth: kind === "item" });
    }
  }
  function scanPath(value: string) {
    const ref = pathAssets.get(value.replace(/^(?:public\/|\/)/, "").split(/[?#]/, 1)[0]);
    if (ref) include(ref);
  }
  function scanText(value: string) {
    for (const word of words(value)) {
      includeMap(word, "story");
      for (const segment of word.split(".")) if (segment !== word) includeMap(segment, "story");
      for (const ref of textAssets.get(word) ?? []) include(ref);
    }
  }
  function scan(value: unknown, field = "", parent: Record<string, unknown> = {}, inStory = false) {
    inStory ||= storyFields.has(field);
    if (typeof value === "string") {
      const kind = Object.hasOwn(assetFields, field) ? assetFields[field] : undefined;
      if (kind) named(kind, value, kind === "texture", typeof parent.texture === "string" ? parent.texture : undefined);
      if (value.includes("/")) scanPath(value);
      if (targetFields.has(field)) includeMap(value, "story");
      if (inStory && !kind) scanText(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) scan(entry, field, parent, inStory);
      return;
    }
    const record = object(value);
    if (field === "switchSprite") {
      for (const id of switchSpriteIds(resolveSwitchSprite(undefined, readSwitchSprite(record)))) named("image", id);
    }
    for (const [key, entry] of Object.entries(record)) {
      // The placement's override is resolved with its prop kind. Fences also
      // carry a separate top and a periodic decoration.
      if (key === "texture" && typeof record.prop === "string") continue;
      if (key === "top" && field === "fence" && typeof entry === "string") named("texture", entry, true);
      scan(entry, key, record, inStory);
    }
  }
  function links(value: unknown, target = false) {
    if (typeof value === "string") {
      if (target) includeMap(value, "link");
    } else if (Array.isArray(value)) {
      for (const entry of value) links(entry, target);
    } else {
      for (const [key, entry] of Object.entries(object(value))) links(entry, targetFields.has(key) || (target && key === "id"));
    }
  }
  function visitMap(map: ReleaseMap) {
    const data = object(map.data);
    // Built-in sky images are catalogued as skies. The generic image scan below covers stills.
    const bandImage = object(data.horizonBand).image;
    if (typeof bandImage === "string") named("sky", bandImage);
    for (const [key, value] of Object.entries(data)) {
      if (linkFields.has(key)) links(value, true);
    }
    for (const id of map.links ?? []) includeMap(id, "link");
    for (const [slot, id] of Object.entries(object(data.textures))) {
      if (typeof id !== "string") continue;
      if (slot === "sky") named("sky", id);
      else if (textureSlots.has(slot)) named("texture", id, id !== "sky");
    }
    for (const [slot, value] of Object.entries(object(data.layers))) {
      if (!slot.endsWith("Texture")) continue;
      const layer = object(value);
      const rows = new Set(list(layer.rows).flatMap(row => typeof row === "string" ? [...row] : []));
      const legend = object(layer.legend);
      for (const symbol of rows) {
        const id = (Object.hasOwn(legend, symbol) ? legend[symbol] : undefined) ?? layer.default;
        if (typeof id === "string") named("texture", id, id !== "sky");
      }
    }
    for (const [key, value] of Object.entries(data)) {
      if (key !== "textures" && key !== "layers") scan(value, key);
    }
    for (const door of list(data.doors)) {
      const { type } = object(door);
      if (typeof type === "string") named("door", type);
    }
    for (const ref of map.refs ?? []) include(ref);
  }

  if (!availableMaps.has(input.startMap)) throw new Error(`Missing ${input.world} start map "${input.startMap}".`);
  includeMap(input.startMap, "start");
  // Start-map links get attribution before the standalone campaign roots.
  for (let i = 0; i < mapQueue.length; i++) visitMap(mapQueue[i]);
  let nextMap = mapQueue.length;
  for (const source of input.story ?? []) scanText(source);
  for (const asset of availableAssets.values()) if (asset.kind === "story") include(asset);
  for (let i = 0; i < assetQueue.length || nextMap < mapQueue.length;) {
    if (nextMap < mapQueue.length) {
      visitMap(mapQueue[nextMap++]);
      continue;
    }
    const asset = assetQueue[i++];
    for (const ref of asset.refs ?? []) include(ref);
    if (asset.kind === "dialogue" || asset.kind === "story") scanText(String(asset.data ?? ""));
    else if (asset.kind === "actor") {
      const { attachments, sockets, effects, ...data } = object(asset.data);
      for (const { kind, id } of actorAttachmentAssetRefs(readActorAttachments(attachments))) named(kind, id);
      scan(data);
    } else scan(asset.data);
  }
  if (input.keepAll) {
    for (const map of availableMaps.values()) includeMap(map.id, "keep-all");
    for (const asset of availableAssets.values()) include({ ...asset, depth: true });
  }
  return { maps: includedMaps, assets: includedAssets, depth };
}
