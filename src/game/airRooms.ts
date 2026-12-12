import { ceilingHeight, doorCrossed, floorHeight } from "./mapGeometry";
import { DIR_VECTOR } from "./movement";
import type { Direction, GameMap, Vec2 } from "./types";

export const VACUUM_AIR = 0.2;
export const AIR_DIRECTIONS = ["N", "E", "S", "W"] as const;
const VENT_RATE = 0.55;
const REFILL_RATE = 0.045;

export type Breach = { cell: Vec2; side: Direction; area: number; height: number };
export type Vent = Breach & { air: number };
type Room = { cells: Vec2[]; volume: number; air: number; breaches: Breach[]; area: number };

export const airCellKey = ({ x, y }: Vec2) => `${x},${y}`;
export const airFaceKey = (cell: Vec2, side: Direction) => `${airCellKey(cell)},${side}`;

export function createAirRooms() {
  let rooms: Room[] = [];
  let byCell = new Map<string, Room>();
  const active = new Set<Room>();
  const venting = new Set<Room>();
  let supply = false;
  let vacuumCells: readonly Vec2[] = [];

  function updateVacuum() {
    vacuumCells = rooms.flatMap(room => room.air < VACUUM_AIR ? room.cells : []);
  }

  function track(room: Room) {
    const losesAir = room.area > 0 && room.air > 0;
    if (losesAir) venting.add(room);
    else venting.delete(room);
    if (losesAir || (room.area === 0 && supply && room.air < 1)) active.add(room);
    else active.delete(room);
  }

  function setBreaches(breaches: readonly Breach[]) {
    for (const room of rooms) {
      room.breaches = [];
      room.area = 0;
    }
    for (const breach of breaches) {
      const room = byCell.get(airCellKey(breach.cell));
      if (!room) continue;
      room.breaches.push(breach);
      room.area += breach.area;
    }
    for (const room of rooms) track(room);
  }

  function rebuild(map: GameMap, openDoors: ReadonlySet<string>) {
    const previous = byCell;
    byCell = new Map();
    rooms = [];
    active.clear();
    venting.clear();
    supply = !!map.airSupply;
    const blocks = (a: Vec2, b: Vec2) => {
      const door = doorCrossed(map, a, b);
      return door !== null && !openDoors.has(airCellKey(door));
    };
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const first = { x, y };
        if (map.cells[y][x] === "wall" || byCell.has(airCellKey(first))) continue;
        const room: Room = { cells: [first], volume: 0, air: 1, breaches: [], area: 0 };
        byCell.set(airCellKey(first), room);
        let airVolume = 0;
        let startsEmpty = !!map.vacuum;
        for (const cell of room.cells) {
          const key = airCellKey(cell);
          const volume = Math.max(0.01, ceilingHeight(map, cell.x, cell.y) - floorHeight(map, cell.x, cell.y));
          startsEmpty ||= !!map.vacuumAt?.(cell.x, cell.y);
          airVolume += volume * (previous.get(key)?.air ?? (map.vacuum || map.vacuumAt?.(cell.x, cell.y) ? 0 : 1));
          room.volume += volume;
          for (const side of AIR_DIRECTIONS) {
            const offset = DIR_VECTOR[side];
            const next = { x: cell.x + offset.x, y: cell.y + offset.y };
            const kind = map.cells[next.y]?.[next.x];
            const nextKey = airCellKey(next);
            if (!kind || kind === "wall" || byCell.has(nextKey) || blocks(cell, next) || blocks(next, cell)) continue;
            if (Math.min(ceilingHeight(map, cell.x, cell.y), ceilingHeight(map, next.x, next.y)) <=
                Math.max(floorHeight(map, cell.x, cell.y), floorHeight(map, next.x, next.y))) continue;
            byCell.set(nextKey, room);
            room.cells.push(next);
          }
        }
        room.air = previous.size === 0 && startsEmpty ? 0 : airVolume / room.volume;
        rooms.push(room);
      }
    }
    updateVacuum();
  }

  return {
    rebuild,
    setBreaches,
    airAt: (cell: Vec2) => byCell.get(airCellKey(cell))?.air ?? 1,
    vacuumCells: () => vacuumCells,
    vents(): Vent[] {
      return [...venting].flatMap(room => room.breaches.map(breach => ({ ...breach, air: room.air })));
    },
    tick(seconds: number) {
      let changed = false;
      for (const room of active) {
        const wasVacuum = room.air < VACUUM_AIR;
        room.air = room.area > 0
          ? Math.max(0, room.air - seconds * VENT_RATE * room.area / room.volume)
          : Math.min(1, room.air + seconds * REFILL_RATE);
        changed ||= wasVacuum !== (room.air < VACUUM_AIR);
        track(room);
      }
      if (changed) updateVacuum();
      return changed;
    },
  };
}
