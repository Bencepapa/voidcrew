// `@approach`: an NPC walks up to the party. It starts two cells to the party's right, a cell ahead (out of sight), and
// comes to the cell before the party; from the left where the right is walled, and straight there where both are.
import { DIR_VECTOR, rightOf } from "../movement";
import { cellAt, doorCrossed } from "../mapGeometry";
import type { Direction, GameMap, Vec2 } from "../types";

const toward = (from: Vec2, to: Vec2): Direction =>
  Math.abs(to.x - from.x) > Math.abs(to.y - from.y) ? (to.x > from.x ? "E" : "W") : to.y > from.y ? "S" : "N";

/** Which way it looks on the step to `path[at]` (0: put at the start): where it goes. Only once it has arrived
 * (`at` past the end) does it turn to the party - turning on the way it would be drawn stepping backwards. */
export function approachFacing(path: readonly Vec2[], at: number, party: Vec2): Direction {
  const last = path.length - 1;
  return at > last || last === 0 ? toward(path[last], party) : toward(path[Math.max(0, at - 1)], path[Math.max(1, at)]);
}

export function approachPath(map: GameMap, party: Vec2, facing: Direction): Vec2[] {
  const ahead = DIR_VECTOR[facing], side = DIR_VECTOR[rightOf(facing)];
  const at = (forward: number, right: number): Vec2 =>
    ({ x: party.x + ahead.x * forward + side.x * right, y: party.y + ahead.y * forward + side.y * right });
  const open = (from: Vec2, to: Vec2) => cellAt(map, to.x, to.y) === "floor" && !doorCrossed(map, from, to);
  if (!open(party, at(1, 0))) return [{ ...party }];
  for (const way of [1, -1]) {
    const path = [at(1, 0), at(1, way), at(1, 2 * way)];
    if (open(path[0], path[1]) && open(path[1], path[2])) return path.reverse();
  }
  return [at(1, 0)];
}
