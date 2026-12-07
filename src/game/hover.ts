// An NPC up in the air (a flier: ActorType.elevation - a bat, a raven, a butterfly; later a floating skull or a
// beholder) never hangs still there: between its steps - idle, waiting, holding in a fight, arrived - it keeps
// drifting round inside its cell (a slow, uneven orbit and a little bob), and its sheet's flying rows (walkRows:
// a wing beat, flames, whatever the sheet draws) keep playing whether it is going anywhere or not. Only on a perch
// (CreatureRest "perched") or dead does it keep still. The AI's cells and slots are untouched: the drift is drawn,
// small enough to stay within its slot's part of the cell (so off walls and clear of the other flier there).
//
// Pure: the actor and its type come in as plain fields.
import type { ActorState, ActorType } from "./actors";

// how far (cells) it drifts from its place in the cell, and how much it bobs (wall heights)
export const HOVER_RADIUS = 0.1;
export const HOVER_BOB = 0.035;
// one round of its orbit (ms): each NPC its own, between these
export const HOVER_PERIOD_MS = [2600, 4200] as const;
// how long each of its flying rows shows while it is in the air (ms)
export const FLAP_MS = 90;

export type HoverType = Pick<ActorType, "elevation">;
export type HoverActor = Pick<ActorState, "diedAt" | "playingDead" | "inVentUntil" | "rest">;

// whether an NPC is up in the air now: a flier, alive, not lying still as if dead, not in a vent - and not sitting
// on its perch (taking off from it or landing on it counts as in the air: it flaps)
export function airborne(type: HoverType | undefined, actor: HoverActor): boolean {
  return (type?.elevation ?? 0) > 0 && actor.diedAt === null && !actor.playingDead && !actor.inVentUntil && actor.rest?.mode !== "perched";
}

// (a steady number from the id, 0..1)
const unit = (id: number, salt: number) => {
  const s = Math.sin((id + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// Its drift at `now` (game ms): x/z in cells from where it would be drawn, y in wall heights - an orbit of its own
// period, way round and phase (by its id), its radius breathing so it wanders rather than circles. Never further
// than `radius` off; y within +-HOVER_BOB.
export function hoverOffset(id: number, now: number, radius = HOVER_RADIUS): { x: number; z: number; y: number } {
  const [lo, hi] = HOVER_PERIOD_MS;
  const period = lo + (hi - lo) * unit(id, 1);
  const turn = unit(id, 2) < 0.5 ? -1 : 1;
  const a = turn * (now / period) * Math.PI * 2 + unit(id, 3) * Math.PI * 2;
  const r = radius * (0.65 + 0.35 * Math.sin(a * 0.43 + unit(id, 4) * 6));
  return { x: Math.cos(a) * r, z: Math.sin(a) * r * 0.8, y: Math.sin(a * 2.3 + unit(id, 5) * 6) * HOVER_BOB };
}

// The flying row it shows at `now`: its sheet's walk rows in turn, on the clock (not on its steps), so the beat goes
// on while it holds its place. Each NPC a little out of step with the others.
export function flightRow(type: Pick<ActorType, "walkRows" | "idleRow">, id: number, now: number): number {
  const rows = type.walkRows;
  if (!rows.length) return type.idleRow;
  return rows[Math.floor(now / FLAP_MS + unit(id, 6) * rows.length) % rows.length];
}
