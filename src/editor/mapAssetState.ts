import { mapSharedRefs, type RefLookups, type SharedRefs } from "../game/mapSharedRefs";
import { simpleShopRefs } from "../game/simpleShop";
import type { GameMap } from "../game/types";

const kinds = {
  textures: "texture", images: "image", props: "prop", doors: "door", actors: "actor", sounds: "sound",
} as const satisfies Record<keyof SharedRefs, string>;

export type MapAssetKind = typeof kinds[keyof typeof kinds] | "shop" | "dialogue";
export type MapAssetRef = { id: string; kind: MapAssetKind };
export type MapAssetIssue = MapAssetRef & { state: "missing" | "draft" };

interface MapAssetLookups extends RefLookups {
  isPublished: (ref: MapAssetRef) => boolean;
  hasDraft: (ref: MapAssetRef) => boolean;
  extraRefs?: (map: GameMap) => Iterable<MapAssetRef>;
}

export function mapAssetState(map: GameMap, lookups: MapAssetLookups): MapAssetIssue[] {
  const shared = mapSharedRefs(map, lookups);
  const refs: MapAssetRef[] = [];
  for (const group of Object.keys(kinds) as (keyof SharedRefs)[]) {
    for (const id of shared[group]) refs.push({ id, kind: kinds[group] });
  }
  for (const { shop } of simpleShopRefs(map)) refs.push({ id: shop, kind: "shop" });
  for (const actor of map.actors ?? []) {
    if (actor.dialogue) refs.push({ id: actor.dialogue.library, kind: "dialogue" });
  }
  for (const ref of lookups.extraRefs?.(map) ?? []) refs.push(ref);

  const issues: MapAssetIssue[] = [];
  const seen = new Set<string>();
  for (const ref of refs) {
    const key = ref.kind + ":" + ref.id;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!lookups.isPublished(ref)) issues.push({ ...ref, state: lookups.hasDraft(ref) ? "draft" : "missing" });
  }
  return issues;
}
