// The scene's doors, by cell, and the texture kits they wear. A kit is made on demand and shared by the doors alike.
import type { DoorType } from "../../game/doorTypes";
import { doorAt } from "../../game/map";
import type { DoorSpec, GameMap } from "../../game/types";
import { DOOR_HALVES, type DoorHalf } from "../doorHalf";
import { isTextureSetId, type TextureSetId } from "../textureSets";
import { doorLook, type DoorLook } from "./doorLook";
import { kitMaterials, type WallKit } from "./walls";

export interface DoorCell {
  x: number;
  z: number;
  spec: DoorSpec;
  key: string;
  look: DoorLook;
  frameKit: WallKit;
  leafKit: WallKit;
}

interface DoorCellsDeps {
  getMap: () => GameMap;
  /** The definition a door's type id stands for. */
  typeOf: (id: string | undefined) => DoorType | undefined;
  createKit: (id: TextureSetId) => WallKit;
}

export function createDoorCells({ getMap, typeOf, createKit }: DoorCellsDeps) {
  const cells = new Map<string, DoorCell>();
  const frames = new Map<TextureSetId, WallKit>();
  const leaves = new Map<TextureSetId, WallKit>();
  const splits = new Map<WallKit, Map<DoorHalf, WallKit>>();
  // every kit not disposed yet, the ones just replaced too
  const alive = new Set<WallKit>();
  const make = (id: TextureSetId) => {
    const kit = createKit(id);
    alive.add(kit);
    return kit;
  };
  const kitFor = (kits: Map<TextureSetId, WallKit>, id: TextureSetId) => {
    let kit = kits.get(id);
    if (!kit) kits.set(id, kit = make(id));
    return kit;
  };
  const lookAt = (x: number, y: number) => {
    const map = getMap(), spec = doorAt(map, x, y);
    return { spec, look: doorLook(spec, typeOf(spec.type), map.textures, isTextureSetId) };
  };
  /** Takes in the door standing on this cell, as the map and its type have it now. */
  function read(x: number, y: number): DoorCell {
    const { spec, look } = lookAt(x, y);
    const cell = { x, z: y, spec, key: `${x},${y}`, look, frameKit: kitFor(frames, look.frame), leafKit: kitFor(leaves, look.leaf) };
    if (look.motion.motion === "split" && !splits.has(cell.leafKit)) {
      splits.set(cell.leafKit, new Map(DOOR_HALVES.map(half => [half, make(look.leaf)])));
    }
    cells.set(cell.key, cell);
    return cell;
  }
  /** These textures' files changed: the doors read from now on get kits made of the new ones. */
  function renew(ids: ReadonlySet<string>) {
    for (const kits of [frames, leaves]) for (const id of kits.keys()) if (ids.has(id)) kits.delete(id);
  }
  /** Lets go of the kits no door wears any more. */
  function sweep() {
    const worn = new Set([...cells.values()].flatMap(({ frameKit, leafKit, look }) =>
      [frameKit, leafKit, ...(look.motion.motion === "split" ? splits.get(leafKit)?.values() ?? [] : [])]));
    for (const kits of [frames, leaves]) for (const [id, kit] of kits) if (!worn.has(kit)) kits.delete(id);
    for (const [leaf, halves] of splits) if (![...halves.values()].some(kit => worn.has(kit))) splits.delete(leaf);
    for (const kit of alive) if (!worn.has(kit)) {
      alive.delete(kit);
      for (const material of kitMaterials(kit)) material.dispose();
    }
  }
  return {
    cells, read, renew, sweep, lookAt,
    kits: (): Iterable<WallKit> => alive,
    halvesOf: (leaf: WallKit): ReadonlyMap<DoorHalf, WallKit> | undefined => splits.get(leaf),
    hasSplit: () => splits.size > 0,
  };
}
export type DoorCells = ReturnType<typeof createDoorCells>;
