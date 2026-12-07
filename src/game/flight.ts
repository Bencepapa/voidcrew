// Flying NPCs (ActorType.elevation above 0, e.g. a bat): they keep a height above the floor under them, so a
// cell's height (a ledge, a step up or down) is no obstacle and they pass over what stands on the floor (fences,
// bushes, crates) wherever there is room for their body above it. Walls still stop them (and closed doors: the
// caller checks those, as for walkers). Their surface (ActorState.y) stays the floor; the lift is drawn and seen
// from on top of it (see flightLift).
import { cellAt, floorHeight } from "./mapGeometry";
import { edgeFenceBetween, fenceIndex } from "./fences";
import { spaceAbove, type Body, type Passage } from "./heights";
import { propBlocksAirborne, propBoxes } from "./props";
import type { GameMap, Vec2 } from "./types";

// How high a flier is lifted off the surface `y` it is over in a cell: its elevation, lowered where the room
// above (to the ceiling or a bridge's underside) is too low for its body of `height` up there.
export function flightLift(map: GameMap, cell: Vec2, y: number, elevation: number, height: number): number {
  if (!(elevation > 0)) return 0;
  return Math.min(elevation, Math.max(0, spaceAbove(map, cell, y) - y - height));
}

// A flier's move to a neighbouring cell (doors aside): onto that cell's floor, whatever the height difference -
// unless a wall is there, the opening between the two cells is too low for it, or a fence on the edge or a big
// prop in the cell leaves no room for it above.
export function flyingPassage(map: GameMap, from: Vec2, to: Vec2, body: Body): Passage {
  if (cellAt(map, to.x, to.y) === "wall") return { kind: "blocked", reason: "wall" };
  const fromFloor = floorHeight(map, from.x, from.y);
  const toFloor = floorHeight(map, to.x, to.y);
  const fromSpace = spaceAbove(map, from, fromFloor);
  const toSpace = spaceAbove(map, to, toFloor);
  if (Math.min(fromSpace, toSpace) - Math.max(fromFloor, toFloor) < body.headroom - 1e-6) return { kind: "blocked", reason: "low" };
  const edge = edgeFenceBetween(fenceIndex(map.props), from, to);
  if (edge) {
    const top = floorHeight(map, edge.x, edge.y) + edge.elevation + edge.height;
    if (Math.min(fromSpace, toSpace) - top < body.headroom - 1e-6) return { kind: "blocked", reason: "prop" };
  }
  // (an invisible wall stops walkers only)
  if (propBlocksAirborne(map, to)) {
    const top = toFloor + Math.max(0, ...propBoxes(map, to.x, to.y).map((box) => box.height));
    if (toSpace - top < body.headroom - 1e-6) return { kind: "blocked", reason: "prop" };
  }
  return { kind: "walk", y: toFloor };
}
