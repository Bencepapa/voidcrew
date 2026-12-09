import { DIR_VECTOR } from "./movement";
import type { DoorSpec, GameMap, LiftSpec, Vec2 } from "./types";
import { cellAt } from "./mapGeometry";
import { parseMap } from "./mapFormat";
import type { MapFile } from "./mapFormat";
import { WORLDS, isWorldId, registerMapWorld, startWorld } from "./worlds";

// every map in src/maps/<world>/, by id (its file name) - a build made for one
// world (VITE_WORLD) takes only its own folder
const files =
  import.meta.env.VITE_WORLD === "fantasy"
    ? import.meta.glob<MapFile>("../maps/fantasy/*.json", { eager: true, import: "default" })
    : import.meta.env.VITE_WORLD === "scifi"
      ? import.meta.glob<MapFile>("../maps/scifi/*.json", { eager: true, import: "default" })
      : import.meta.glob<MapFile>("../maps/**/*.json", { eager: true, import: "default" });
export const MAPS: Record<string, GameMap> = Object.fromEntries(
  Object.entries(files).map(([path, file]) => {
    const id = path.replace(/^.*\/(.+)\.json$/, "$1");
    const folder = /\/maps\/([^/]+)\//.exec(path)?.[1];
    registerMapWorld(id, isWorldId(folder) ? folder : "scifi");
    return [id, parseMap(id, file)];
  }),
);

// The default deck for the selected world.
const world = startWorld();
function defaultMap(): GameMap {
  const maps = Object.values(MAPS);
  return MAPS[WORLDS[world].startMap] ?? maps.find(map => map.world === world) ?? maps[0];
}
export let START_MAP = defaultMap();

export function removeMap(id: string) {
  delete MAPS[id];
  if (START_MAP?.id === id) START_MAP = defaultMap();
}

// Whether a door can stand in a cell (the editor moving one there): a floor
// cell walled on two opposite sides and open across them - the passage the
// door shuts, with walls for its frame to sit in. (`ignore`: the door being
// moved, which counts as floor - it may only slide along its corridor.)
export function doorFits(map: GameMap, cell: Vec2, ignore?: Vec2): boolean {
  const kind = (x: number, y: number) => (ignore && x === ignore.x && y === ignore.y ? "floor" : cellAt(map, x, y));
  if (kind(cell.x, cell.y) !== "floor") return false;
  const wall = (x: number, y: number) => kind(x, y) === "wall";
  const ns = wall(cell.x - 1, cell.y) && wall(cell.x + 1, cell.y) && !wall(cell.x, cell.y - 1) && !wall(cell.x, cell.y + 1);
  const ew = wall(cell.x, cell.y - 1) && wall(cell.x, cell.y + 1) && !wall(cell.x - 1, cell.y) && !wall(cell.x + 1, cell.y);
  return ns || ew;
}

export { bridgeAt, cellAt, ceilingHeight, DOOR_EDGE_OFFSET, doorAt, doorCrossed, doorFacingAt, floorHeight, ladderBetween, windowPanels } from "./mapGeometry";

export function liftAt(map: GameMap, cell: Vec2): LiftSpec | undefined {
  return map.lifts?.find((l) => l.cell.x === cell.x && l.cell.y === cell.y);
}

// the lift door of a lift cabin: the lift door facing away from it
export function liftDoorOf(map: GameMap, cabin: Vec2): DoorSpec | undefined {
  return map.doors?.find((d) => {
    const v = DIR_VECTOR[d.facing];
    return d.kind === "lift" && d.cell.x - v.x === cabin.x && d.cell.y - v.y === cabin.y;
  });
}
