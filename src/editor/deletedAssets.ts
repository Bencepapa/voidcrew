// The deleted shared assets a map still names. A deleted NPC, prop or picture just does not appear in the game, so the
// Problems list names each one with its place. What was deleted is known from the deletion marks alone (assetRetirements.ts):
// a kind and an id, no name.
import type { GameMap, Vec2 } from "../game/types";
import type { AssetKind } from "./assetDeletionLogic";

export interface DeletedAsset {
  kind: AssetKind;
  id: string;
  /** its place, or the first of them for a texture; none for the map's own sky, music, loading picture… */
  cell?: Vec2;
  /** the places of a texture (cells, faces) */
  count: number;
}

const SHARED_ID = /(?:fantasy|scifi)_[a-z]+_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;
// (dialogues, shops and stories have plain names: only the fields that hold one are read as such)
const NAMED: Record<string, AssetKind> = { library: "dialogue", shop: "shop" };
const plain = (kind: AssetKind) => kind === "dialogue" || kind === "shop" || kind === "story";
const SIDES = ["N", "E", "S", "W"] as const;

const cellOf = (value: unknown): Vec2 | undefined => {
  const entry = value as { cell?: Vec2; x?: unknown; y?: unknown };
  if (typeof entry?.cell?.x === "number" && typeof entry.cell.y === "number") return { x: entry.cell.x, y: entry.cell.y };
  return typeof entry?.x === "number" && typeof entry.y === "number" ? { x: entry.x, y: entry.y } : undefined;
};

/** `kindsOf`: the kinds an id has been deleted as (none: it has not been). */
export function deletedAssets(map: GameMap, kindsOf: (id: string) => readonly AssetKind[]): DeletedAsset[] {
  const found = new Map<string, DeletedAsset>();
  const note = (kind: AssetKind, id: string, cell?: Vec2) => {
    // every use of a texture is one row: a floor of it would fill the list
    const key = `${kind}|${id}|${kind === "texture" || !cell ? "" : `${cell.x},${cell.y}`}`;
    const known = found.get(key);
    if (!known) found.set(key, { kind, id, ...(cell && { cell }), count: 1 });
    else {
      known.count++;
      known.cell ??= cell;
    }
  };
  const read = (value: unknown, field: string, cell?: Vec2) => {
    if (typeof value === "string") {
      const named = NAMED[field];
      if (named && kindsOf(value).includes(named)) return note(named, value, cell);
      for (const id of new Set([value, ...(value.match(SHARED_ID) ?? [])])) {
        const kind = kindsOf(id).find(entry => !plain(entry));
        if (kind) note(kind, id, cell);
      }
    } else if (Array.isArray(value)) for (const entry of value) read(entry, field, cell);
    else if (value && typeof value === "object") for (const [key, entry] of Object.entries(value)) read(entry, key, cell);
  };
  for (const [field, value] of Object.entries(map)) {
    // (structureKey is the map again, as one text)
    if (field === "structureKey" || field === "cells" || field === "floorHeights" || field === "ceilingHeights") continue;
    if (Array.isArray(value)) for (const entry of value) read(entry, field, cellOf(entry));
    else read(value, field);
  }
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (map.cells[y][x] === "wall") continue;
    for (const id of [map.floorAt?.(x, y), map.wallTextureAt?.(x, y), map.ceilingTextureAt?.(x, y), ...SIDES.map(side => map.faceTextureAt?.(x, y, side))])
      if (id && kindsOf(id).includes("texture")) note("texture", id, { x, y });
  }
  return [...found.values()];
}
