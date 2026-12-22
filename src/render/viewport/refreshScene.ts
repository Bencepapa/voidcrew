// Puts changed shared content into the scene that is on screen: the props of an edited type built anew where they stand,
// an NPC's new sheet, an item's new picture, a wall texture's new maps. What it can't take over (a wall's new depth map,
// a door's panel, a texture that is gone) is left to a whole new build: refresh() answers with the reason then.
import * as THREE from "three";
import { ACTOR_TYPES } from "../../game/actors";
import { PROP_TYPES, type PropType } from "../../game/props";
import type { GameMap, PropSpec } from "../../game/types";
import { propCastsBakedShadow } from "../lightGrid";
import { actorSheetFiles } from "../actorSheetFiles";
import { pickupTexture, sceneImage } from "../sharedImages";
import { TEXTURE_SETS, type TextureSetFiles } from "../textureSets";
import { textureTuning } from "../textureTuning";
import type { RefreshCause } from "./refreshLog";
import { deckTextureChange, kitShape, type SceneChanges } from "./sceneChanges";
import { MAP_SLOTS, replaceMaps } from "./replaceMaps";
import { kitMaterials, type WallKit } from "./walls";

const LOAD_WAIT_MS = 10_000;
/** Kinds whose model may wear the deck's own wall set without naming it. */
const WEARS_DECK = new Set<PropType["kind"]>(["fence", "pillar", "roof"]);

export interface RefreshSceneDeps {
  getMap: () => GameMap;
  scene: THREE.Scene;
  primarySet: string;
  isReady: () => boolean;
  isDisposed: () => boolean;
  /** false while a debug view stands in for the materials' own maps. */
  mapsShown: () => boolean;
  deckKits: () => Iterable<WallKit>;
  doorKits: () => Iterable<WallKit>;
  propKits: Map<string, WallKit>;
  ownMaterials: readonly THREE.MeshStandardMaterial[];
  createWallKit: (id: string, displace: boolean, accent: boolean) => WallKit;
  /** The kits' depth map moved to `url`: true if the relief there is the same, which the kits and the cache then go by. */
  adoptDepth: (kits: readonly WallKit[], url: string) => Promise<boolean>;
  copyMapViews: (from: THREE.Material, to: THREE.Material) => void;
  /** Loads a picture into the scene's cache; settles when it is in or has failed. */
  loadTexture: (url: string) => Promise<unknown>;
  propUsesTexture: (spec: PropSpec, id: string) => boolean;
  refreshProps: (matches: (spec: PropSpec, key: string | undefined) => boolean) => Promise<number[]>;
  refreshActors: (types: ReadonlySet<string>) => void;
  refreshItems: (ids: ReadonlySet<string>) => void;
  bakeSoon: () => void;
  onChanged: (changed: { props: readonly number[]; actors: ReadonlySet<string>; items: ReadonlySet<string>; textures: readonly string[]; materials: ReadonlySet<THREE.Material> }) => void;
}

export function createSceneRefresh(deps: RefreshSceneDeps) {
  const { propKits } = deps;
  let queue: Promise<void> = Promise.resolve();

  /**
   * Takes the changes over in place. Null once done; else what stands in the way: the scene has to be built again.
   * (Torn down meanwhile: done as well, the new scene is made of what is there now.)
   */
  function refresh(changes: SceneChanges): Promise<RefreshCause | null> {
    const work = queue.then(() => attempt(changes));
    queue = work.then(() => {}, () => {});
    return work.catch(error => {
      console.error("Scene refresh failed:", error);
      return { kind: "other" };
    });
  }

  async function attempt(changes: SceneChanges): Promise<RefreshCause | null> {
    if (deps.isDisposed()) return null;
    if (!deps.isReady()) return { kind: "loading" };
    const map = deps.getMap();
    const swaps: string[] = [];
    const { textures } = changes;
    if (textures.size && !deps.mapsShown()) return { kind: "debugView" };
    for (const id of textures) {
      const set = (TEXTURE_SETS as Record<string, TextureSetFiles>)[id];
      if (!set) return { kind: "removed", id };
      if ([...deps.doorKits()].some(kit => kit.id === id)) return { kind: "door", id };
      const worn = [...deps.deckKits()].filter(kit => kit.id === id);
      const change = deckTextureChange(worn.map(kit => kit.shape), kitShape(set, textureTuning(id)));
      if (change === "build") return { kind: "texture", id };
      if (change === "depth" && !await deps.adoptDepth(worn, set.depth)) return deps.isDisposed() ? null : { kind: "depth", id };
      if (change !== "none") swaps.push(id);
      // (worn by nothing yet: it stood in as something else until now)
      else if (![...propKits.values()].some(kit => kit.id === id) && !map.props?.some(spec => deps.propUsesTexture(spec, id))) return { kind: "newTexture", id };
    }
    const gone = map.props?.find(({ prop }) => changes.props.has(prop) && !PROP_TYPES[prop])?.prop ??
      map.actors?.find(({ actor }) => changes.actors.has(actor) && !ACTOR_TYPES[actor])?.actor ??
      map.items?.find(({ item }) => changes.items.has(item) && !sceneImage(item)?.pickup)?.item;
    if (gone) return { kind: "removed", id: gone };
    // (a puddle is part of the scene's water: see puddleProps.ts)
    const puddle = map.props?.find(({ prop }) => changes.props.has(prop) && PROP_TYPES[prop].kind === "puddle");
    if (puddle) return { kind: "puddle", id: puddle.prop };
    await run(changes, swaps);
    return null;
  }

  // (the new pictures first: nothing turns blank while they load)
  async function preload(changes: SceneChanges) {
    const urls = new Set<string | undefined>();
    for (const id of changes.textures) {
      const set = (TEXTURE_SETS as Record<string, TextureSetFiles>)[id];
      if (set) for (const url of [set.diffuse, set.normal, set.depth, set.surface, set.emissive, set.glow]) urls.add(url);
    }
    for (const id of changes.actors) if (ACTOR_TYPES[id] && !ACTOR_TYPES[id].wisp) {
      const files = actorSheetFiles(ACTOR_TYPES[id]);
      urls.add(files.diffuse).add(files.normal);
    }
    for (const id of changes.items) if (sceneImage(id)?.pickup) {
      const files = pickupTexture(id);
      urls.add(files.diffuse).add(files.normal).add(files.depth);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      Promise.all([...urls].filter(url => url !== undefined).map(url => deps.loadTexture(url))),
      new Promise(resolve => { timer = setTimeout(resolve, LOAD_WAIT_MS); }),
    ]);
    clearTimeout(timer);
  }

  async function run(changes: SceneChanges, swaps: readonly string[]) {
    await preload(changes);
    if (deps.isDisposed()) return;
    const materials = new Set<THREE.Material>();
    for (const id of swaps) for (const material of swapMaps(id)) materials.add(material);
    let props: number[] = [];
    const retired = dropPropKits(kit => changes.textures.has(kit.id));
    let casts = false;
    const wears = (spec: PropSpec, key: string | undefined, id: string) => deps.propUsesTexture(spec, id) || !!key?.includes(id) ||
      (id === deps.primarySet && (WEARS_DECK.has(PROP_TYPES[spec.prop].kind) || !!key?.includes("|floor|")));
    if (changes.props.size || changes.textures.size) {
      props = await deps.refreshProps((spec, key) => {
        if (changes.props.has(spec.prop)) {
          if (propCastsBakedShadow(spec)) casts = true;
          return true;
        }
        return [...changes.textures].some(id => wears(spec, key, id));
      });
    }
    if (deps.isDisposed()) return;
    if (changes.actors.size) deps.refreshActors(changes.actors);
    if (changes.items.size) {
      retired.push(...dropPropKits(kit => [...changes.items].some(id => kit.id === `item_${id}`)));
      deps.refreshItems(changes.items);
    }
    for (const kit of retired) for (const material of kitMaterials(kit)) material.dispose();
    if (casts) deps.bakeSoon();
    deps.onChanged({ props, actors: changes.actors, items: changes.items, textures: swaps, materials });
  }

  function dropPropKits(gone: (kit: WallKit) => boolean): WallKit[] {
    const dropped: WallKit[] = [];
    for (const [key, kit] of propKits) if (gone(kit)) {
      propKits.delete(key);
      dropped.push(kit);
    }
    return dropped;
  }

  // The deck's surfaces keep their geometry and materials; every material showing one of the texture's old pictures
  // (the kits' own, and the copies made of them) gets the new one in its place.
  function swapMaps(id: string): Set<THREE.Material> {
    const fresh = deps.createWallKit(id, true, false);
    const next = new Map<THREE.Texture, THREE.Texture>();
    const materials = new Set<THREE.Material>(deps.ownMaterials);
    for (const kit of deps.deckKits()) {
      if (kit.id !== id) continue;
      for (const [old, made] of [[kit.wallMat, fresh.wallMat], [kit.litMat, fresh.litMat]] as const) {
        if (!old || !made) continue;
        for (const slot of MAP_SLOTS) {
          const from = old[slot], to = made[slot];
          if (from && to && from !== to) next.set(from, to);
        }
      }
      kit.textures = kit.textures.map(texture => next.get(texture) ?? texture);
      for (const material of kitMaterials(kit)) {
        materials.add(material);
        deps.copyMapViews(fresh.wallMat, material);
      }
    }
    deps.scene.traverse(object => {
      const material = (object as THREE.Mesh).material;
      if (material) for (const one of Array.isArray(material) ? material : [material]) materials.add(one);
    });
    const changed = replaceMaps(materials, next);
    for (const material of kitMaterials(fresh)) material.dispose();
    return changed;
  }

  return { refresh };
}
