import { textureTuning, textureTuningSnapshot } from "../render/textureTuning";
import { airFaceKey, createAirRooms } from "./airRooms";
import { airWindows, type AirWindow } from "./airWindows";
import type { GlassFinish } from "./glassFinish";
import type { Direction, GameMap, Vec2 } from "./types";
import { changeWindowFinish, type AirAction, type WindowFace } from "./windowGlass";
import { countWindowShot } from "./windowShots";

/** What the party (or a story) did to the windows of a level. */
export interface AtmosphereSave { windows: [string, GlassFinish][]; shots: [string, number][] }

/** `saved`: for the first level it is given, when a saved game is loaded. */
export function createAtmosphere(saved?: AtmosphereSave) {
  let rooms = createAirRooms();
  let windows: AirWindow[] = [];
  let overrides = new Map<string, GlassFinish>();
  const shotHits = new Map<string, number>();
  let revision = 0;
  let previous: GameMap | undefined;
  let open: ReadonlySet<string> | undefined;
  let tuning: ReturnType<typeof textureTuningSnapshot> | undefined;
  let scope: string | undefined;
  const finish = (cell: Vec2, side: Direction) => overrides.get(airFaceKey(cell, side));
  const readBreaches = () => rooms.setBreaches(windows.filter(window => (finish(window.cell, window.side) ?? window.finish) === "broken"));
  const sameDoors = (a: ReadonlySet<string> | undefined, b: ReadonlySet<string>) =>
    a === b || (a?.size === b.size && [...a].every(key => b.has(key)));

  return {
    sync(map: GameMap, doors: ReadonlySet<string>, nextScope: string) {
      const currentTuning = textureTuningSnapshot();
      const reset = scope !== nextScope || previous?.vacuum !== map.vacuum || previous?.vacuumAt !== map.vacuumAt;
      if (reset) {
        rooms = createAirRooms();
        overrides = new Map(scope === undefined ? saved?.windows : undefined);
        shotHits.clear();
        if (scope === undefined) for (const [key, hits] of saved?.shots ?? []) shotHits.set(key, hits);
        revision++;
        scope = nextScope;
      }
      if (reset || map.cells !== previous?.cells || map.floorHeights !== previous?.floorHeights ||
          map.ceilingHeights !== previous?.ceilingHeights || map.doors !== previous?.doors ||
          map.airSupply !== previous?.airSupply || !sameDoors(open, doors)) {
        rooms.rebuild(map, reset ? new Set() : doors);
        if (reset && doors.size) rooms.rebuild(map, doors);
        readBreaches();
      }
      if (reset || map.cells !== previous?.cells || map.floorHeights !== previous?.floorHeights ||
          map.ceilingHeights !== previous?.ceilingHeights || map.faceTextureAt !== previous?.faceTextureAt ||
          map.faceLevelTextureAt !== previous?.faceLevelTextureAt || map.wallTextureAt !== previous?.wallTextureAt ||
          map.textures?.wall !== previous?.textures?.wall || tuning !== currentTuning) {
        windows = map.world === "scifi" ? airWindows(map, textureTuning) : [];
        readBreaches();
      }
      previous = map;
      open = doors;
      tuning = currentTuning;
    },
    change(kind: AirAction, cell: Vec2, side: Direction) {
      const key = airFaceKey(cell, side);
      const face = windows.filter(window => airFaceKey(window.cell, window.side) === key);
      const changed = face.find(window => {
        const current = finish(cell, side) ?? window.finish;
        return changeWindowFinish(kind, current, window.finish) !== current;
      });
      if (!changed) return false;
      const next = changeWindowFinish(kind, finish(cell, side) ?? changed.finish, changed.finish);
      if (kind === "seal-breach") shotHits.delete(key);
      if (face.every(window => window.finish === next)) overrides.delete(key);
      else overrides.set(key, next);
      revision++;
      readBreaches();
      return true;
    },
    shot({ cell, side }: WindowFace, random: () => number) {
      if (!previous?.windowShots || previous.world !== "scifi") return undefined;
      const key = airFaceKey(cell, side);
      const face = windows.filter(window => airFaceKey(window.cell, window.side) === key);
      const current = finish(cell, side) ?? face.find(window => window.finish !== "broken")?.finish;
      if (!current) return undefined;
      const counted = countWindowShot(previous.windowShots, current, shotHits.get(key) ?? 0, random);
      if (counted) shotHits.set(key, counted.count);
      return counted?.action;
    },
    hasWindow: (cell: Vec2, side: Direction) => windows.some(window => window.side === side && window.cell.x === cell.x && window.cell.y === cell.y),
    finish,
    save: (): AtmosphereSave => ({ windows: [...overrides], shots: [...shotHits] }),
    revision: () => revision,
    tick: (dt: number) => rooms.tick(dt),
    airAt: (cell: Vec2) => rooms.airAt(cell),
    vacuumCells: () => rooms.vacuumCells(),
    vents: () => rooms.vents(),
  };
}

export type Atmosphere = ReturnType<typeof createAtmosphere>;

