// Creatures at rest on perches (see concept/billboard-attachments-plan.md section 8): the map's spawn table
// (MapFile.creatures) puts real NPCs on the perches its assets carry, rolled once at level load; each keeps a
// CreatureRest on its ActorState - perched, startled (taking off, getting away from what startled it) or flying
// (about like a harmless one; after a calm spell it heads for a free perch and lands). The AI's steps while
// startled or heading for a perch are in actors.ts stepActors; this module is what decides the states.
//
// Pure: the actor types come in through `typeOf` (actors.ts can't load in a plain test).
import type { ActorState, ActorType } from "./actors";
import { tickRestCall, type RestCall } from "./creatureCalls";
import type { CreatureSpawnSpec } from "./creatureSpawns";
import type { AttachmentContext } from "./mapEnvironment";
import { neutralProvoked } from "./neutralActors";
import type { PerchSpec } from "./perches";
import type { ResolvedPerch } from "./perchPositions";
import { attachmentChance } from "./propAttachments";
import { roll } from "./roll";
import type { Direction, PropSpec, Vec2 } from "./types";

export type PerchPose = PerchSpec["pose"];
export type RestMode = "perched" | "startled" | "flying";

// A perch place as a creature takes it: the perch's point (world: x/z in cells, y in wall heights), its slot on it
// (a perch with room for more holds them side by side) - and, on a billboard, the sprite's plane it is drawn in.
export interface RestSpot {
  key: string;
  pose: PerchPose;
  cell: Vec2;
  world: { x: number; y: number; z: number };
  slot: number;
  facing?: number;
  // a billboard's perch: the sprite's pivot (cells) and the point's offset in its plane - across it and toward
  // the viewer (cells, the prop's scale in it); the sprite turns to the camera round its pivot, and so does the spot
  plane?: { pivotX: number; pivotZ: number; across: number; out: number };
}

export interface CreatureRest {
  mode: RestMode;
  // when this state began (game ms)
  since: number;
  // perched: the spot it sits on; startled: the one it left (its take-off starts there); flying: the one it is
  // heading for, or null
  spot: RestSpot | null;
  // where it may settle: its spawn row's tags (none: any perch) and the poses its sheet has
  tags?: string[];
  poses: PerchPose[];
  // what startled it (it gets away from there)
  from?: Vec2;
  // flying with nowhere to go: when it looks again
  lookAt?: number;
  call?: RestCall;
}

// how long the take-off and the landing take (drawn: from the perch to the air and back)
export const TAKEOFF_MS = 450;
export const LAND_MS = 600;
// how long it keeps fleeing once startled before it just flies about
export const STARTLE_MS = 2500;
// flying about this long after a startle before it looks for a perch; then it looks every LOOK_MS
export const REST_CALM_MS = 8000;
export const LOOK_MS = 2000;
// what startles it: the party this close (cells), another NPC this close, a dropped item this close
export const PARTY_STARTLE = 2.5;
export const NPC_STARTLE = 1.5;
export const DROP_NOISE = 2.5;
// how far it looks for a perch to settle on (cells)
export const SEEK_RADIUS = 12;
// how far apart creatures sharing a perch sit (cells)
export const SLOT_SPACING = 0.18;

// a noise (a shot, a fight, a door, a dropped item) heard this far round its cell (cells)
export interface Noise { x: number; y: number; radius: number }
export const NOISE_RADIUS = { shot: 6, combat: 5, door: 3, drop: DROP_NOISE } as const;

export type RestType = Pick<ActorType, "passive" | "neutral" | "ambient" | "hangRow" | "callRow" | "restCall" | "ceiling" | "stationary" | "crawler" | "restless">;

// the poses an NPC type can rest in: hanging if its sheet has a hanging row (a bat), else sitting (a bird, an
// insect); none for a fixture or a crawler
export function creaturePoses(type: RestType | undefined): PerchPose[] {
  if (!type || type.stationary || type.ceiling || type.crawler) return [];
  return type.hangRow !== undefined ? ["hang"] : ["sit"];
}

export const perchFits = (perch: Pick<ResolvedPerch, "pose" | "tags">, poses: readonly PerchPose[], tags?: readonly string[]): boolean =>
  poses.includes(perch.pose) && (!tags?.length || perch.tags.some((tag) => tags.includes(tag)));

export interface PlannedCreature { row: number; actor: string; perch: ResolvedPerch; slot: number }

// Who sits where on a level: each row of the spawn table over the perches that fit it (pose and tags), in an order
// rolled from the level's scope, each free place on a perch rolling the row's chance - up to the row's max, a
// perch's capacity shared by all rows. The same scope, map and context: the same creatures.
export function planCreatureSpawns(rows: readonly CreatureSpawnSpec[] | undefined, perches: readonly ResolvedPerch[], options: {
  scope: string;
  ctx: AttachmentContext;
  poses: (actor: string) => readonly PerchPose[];
  chanceMul?: (perch: ResolvedPerch) => number;
}): PlannedCreature[] {
  const { scope, ctx, poses, chanceMul } = options;
  const used = new Map<string, number>();
  const out: PlannedCreature[] = [];
  (rows ?? []).forEach((row, r) => {
    const can = poses(row.actor);
    if (!can.length || row.max <= 0) return;
    const candidates = perches
      .filter((perch) => perchFits(perch, can, row.tags))
      .map((perch) => ({ perch, order: roll(`${scope}|creature-order|${r}|${perch.key}`) }))
      .sort((a, b) => a.order - b.order || (a.perch.key < b.perch.key ? -1 : 1));
    let count = 0;
    for (const { perch } of candidates) {
      if (count >= row.max) break;
      const chance = attachmentChance(row, ctx, chanceMul?.(perch) ?? 1);
      while (count < row.max) {
        const slot = used.get(perch.key) ?? 0;
        if (slot >= perch.capacity || roll(`${scope}|creature|${r}|${perch.key}|${slot}`) >= chance) break;
        out.push({ row: r, actor: row.actor, perch, slot });
        used.set(perch.key, slot + 1);
        count++;
      }
    }
  });
  return out;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

// A perch's place for the creature in `slot` (props: the map's, for a billboard's scale)
export function restSpot(perch: ResolvedPerch, slot: number, props?: readonly Pick<PropSpec, "scale">[]): RestSpot {
  const shift = slot === 0 ? 0 : (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * SLOT_SPACING;
  const base = {
    key: perch.key, pose: perch.pose, cell: { ...perch.cell }, slot,
    ...(perch.facing === undefined ? {} : { facing: perch.facing }),
  };
  if (perch.plane) {
    const scale = props?.[perch.plane.propIndex]?.scale ?? 1;
    const across = perch.plane.local.x * scale;
    return {
      ...base, world: { ...perch.world, x: round(perch.world.x + shift) },
      plane: { pivotX: round(perch.world.x - across), pivotZ: perch.world.z, across: round(across + shift), out: round(perch.plane.local.z * scale + 0.02) },
    };
  }
  const turn = ((perch.facing ?? 0) * Math.PI) / 180;
  // (side by side across the way it faces)
  return { ...base, world: { x: round(perch.world.x + Math.cos(turn) * shift), y: perch.world.y, z: round(perch.world.z + Math.sin(turn) * shift) } };
}

// the way a perch's facing (degrees: 0 south, 90 west, 180 north, 270 east) is nearest
export function facingDirection(degrees: number | undefined, fallback: Direction): Direction {
  if (degrees === undefined) return fallback;
  return (["S", "W", "N", "E"] as const)[Math.round((((degrees % 360) + 360) % 360) / 90) % 4];
}

// A perched creature's rest as it is spawned
export const perchedRest = (spot: RestSpot, poses: PerchPose[], tags: string[] | undefined, now: number): CreatureRest => ({
  mode: "perched", since: now - LAND_MS, spot, poses, ...(tags?.length ? { tags: [...tags] } : {}),
});

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const spotCell = (spot: RestSpot): Vec2 => ({ x: spot.world.x, y: spot.world.z });
const alive = (a: ActorState) => a.diedAt === null && !a.playingDead && !a.inVentUntil;

// whether a type fights as an ordinary enemy (not harmless, not neutral, not decor): such a one gives up resting
// once startled
const fighter = (type: RestType) => !type.passive && !type.neutral && !type.ambient;

export interface RestWorld {
  now: number;
  // where the party is (null: nowhere - downed)
  party: Vec2 | null;
  noises: readonly Noise[];
  perches: readonly ResolvedPerch[];
  typeOf: (name: string) => RestType | undefined;
  spotOf: (perch: ResolvedPerch, slot: number) => RestSpot;
  random?: () => number;
}

// What startles a perched creature now, if anything: where it came from (a hit: the party)
export function startledBy(actor: ActorState, actors: readonly ActorState[], world: Pick<RestWorld, "party" | "noises" | "typeOf">): Vec2 | null {
  const rest = actor.rest;
  if (!rest || rest.mode !== "perched" || !rest.spot) return null;
  const at = spotCell(rest.spot);
  if (actor.hitAt > rest.since) return world.party ?? at;
  for (const noise of world.noises) if (distance(at, noise) <= noise.radius) return { x: noise.x, y: noise.y };
  if (world.party && distance(at, world.party) <= PARTY_STARTLE) return world.party;
  for (const other of actors) {
    // (another resting creature, or decor, is no threat)
    if (other === actor || !alive(other) || other.rest || world.typeOf(other.type)?.ambient) continue;
    if (distance(at, other.cell) <= NPC_STARTLE) return other.cell;
  }
  return null;
}

// how many creatures take (sit on, or head for) each perch place: key -> slots
function takenSlots(actors: readonly ActorState[]): Map<string, Set<number>> {
  const taken = new Map<string, Set<number>>();
  for (const a of actors) {
    const spot = a.diedAt === null ? a.rest?.spot : null;
    if (!spot || a.rest?.mode === "startled") continue;
    const set = taken.get(spot.key) ?? new Set<number>();
    set.add(spot.slot);
    taken.set(spot.key, set);
  }
  return taken;
}

// the nearest free perch place that suits it, away from the party
export function findPerch(actor: ActorState, actors: readonly ActorState[], world: Pick<RestWorld, "party" | "perches" | "spotOf">): RestSpot | null {
  const rest = actor.rest;
  if (!rest) return null;
  const taken = takenSlots(actors.filter((a) => a !== actor));
  let best: { perch: ResolvedPerch; slot: number; d: number } | null = null;
  for (const perch of world.perches) {
    if (!perchFits(perch, rest.poses, rest.tags)) continue;
    const at = { x: perch.world.x, y: perch.world.z };
    const d = distance(actor.cell, at);
    if (d > SEEK_RADIUS || (best && d >= best.d)) continue;
    if (world.party && distance(at, world.party) <= PARTY_STARTLE + 1) continue;
    const used = taken.get(perch.key);
    let slot = 0;
    while (used?.has(slot)) slot++;
    if (slot >= perch.capacity) continue;
    best = { perch, slot, d };
  }
  return best ? world.spotOf(best.perch, best.slot) : null;
}

// One tick of the resting creatures' states (the others as they are; the same array if nothing changed):
// perched -> startled (by a hit, a noise in its radius, the party or another NPC close by) -> flying after
// STARTLE_MS -> after REST_CALM_MS it picks a free perch and, once next to it and still, lands -> perched.
// A neutral one provoked fights as usual (no perch till it calms down); an ordinary fighter stops resting once
// startled. The steps themselves are stepActors'.
export function tickRest(actors: readonly ActorState[], world: RestWorld): readonly ActorState[] {
  const { now } = world;
  let changed = false;
  const next = actors.map((a) => {
    const rest = a.rest;
    if (!rest || a.diedAt !== null) return a;
    const type = world.typeOf(a.type);
    if (!type) return a;
    const set = (patch: Partial<ActorState>) => {
      changed = true;
      return { ...a, ...patch };
    };
    if (rest.mode === "perched") {
      const from = startledBy(a, actors, world);
      if (!from) {
        if (!type.restCall || type.callRow === undefined || !rest.spot || now - rest.since < LAND_MS) return a;
        const call = tickRestCall(rest.call, now, world.random ?? Math.random);
        return call === rest.call ? a : set({ rest: { ...rest, call } });
      }
      return set({
        rest: { ...rest, mode: "startled", since: now, from, call: undefined },
        waitUntil: now + TAKEOFF_MS,
        moveStart: now - 1e6,
      });
    }
    if (rest.mode === "startled") {
      if (now - rest.since < STARTLE_MS) return a;
      // (a restless flier comes back to it once the fight is over)
      if (fighter(type) && !type.restless) return set({ rest: undefined });
      return set({ rest: { ...rest, mode: "flying", since: now, spot: null, from: undefined } });
    }
    // flying
    if (neutralProvoked(type, a, now) || (fighter(type) && a.hostile)) return rest.spot || now - rest.since > 1000 ? set({ rest: { ...rest, spot: null, since: now } }) : a;
    if (rest.spot) {
      const target = rest.spot;
      const at = spotCell(target);
      const rivals = takenSlots(actors.filter((o) => o !== a)).get(target.key);
      if (rivals?.has(target.slot) || (world.party && distance(at, world.party) <= PARTY_STARTLE)) {
        return set({ rest: { ...rest, spot: null, lookAt: now + LOOK_MS } });
      }
      const moving = now - a.moveStart < a.moveMs;
      const near = Math.abs(a.cell.x - target.cell.x) + Math.abs(a.cell.y - target.cell.y) <= 1;
      if (!moving && near) {
        return set({
          rest: { ...rest, mode: "perched", since: now, lookAt: undefined },
          facing: facingDirection(target.facing, a.facing),
          waitUntil: now + LAND_MS,
          hostile: false,
          lastSeenCell: null,
        });
      }
      return a;
    }
    if (now - rest.since < REST_CALM_MS || now < (rest.lookAt ?? 0)) return a;
    const spot = findPerch(a, actors, world);
    return set({ rest: spot ? { ...rest, spot, lookAt: undefined } : { ...rest, lookAt: now + LOOK_MS } });
  });
  return changed ? next : actors;
}

// Where stepActors steers a resting creature this step: away from what startled it, toward the perch it is
// heading for - or nowhere special (null: it goes about as usual). A perched one doesn't move at all (see restHolds).
export function restGoal(rest: CreatureRest | undefined): { flee: Vec2 } | { seek: Vec2 } | null {
  if (!rest) return null;
  if (rest.mode === "startled" && rest.from) return { flee: rest.from };
  if (rest.mode === "flying" && rest.spot) return { seek: rest.spot.cell };
  return null;
}

// a perched creature: it holds still, takes no cell slot and blocks nobody
export const restHolds = (actor: Pick<ActorState, "rest">): boolean => actor.rest?.mode === "perched";

// Where a creature is drawn against its perch: how far it is between the air (0) and the perch (1) - taking off
// (startled, from the perch it left) or landing (perched) - and so whether its spot applies at all.
export function perchBlend(rest: CreatureRest | undefined, now: number): number {
  if (!rest?.spot) return 0;
  if (rest.mode === "perched") return Math.min(1, Math.max(0, (now - rest.since) / LAND_MS));
  if (rest.mode === "startled") return 1 - Math.min(1, Math.max(0, (now - rest.since) / TAKEOFF_MS));
  return 0;
}

// The point (x/z cells, y wall heights) a perch spot is drawn at seen from the camera at camX/camZ, and the yaw of
// the quad: a billboard's spot turns with its sprite (in the sprite's plane), any other stays put and faces the camera.
export function spotView(spot: RestSpot, camX: number, camZ: number): { x: number; y: number; z: number; yaw: number } {
  if (spot.plane) {
    const { pivotX, pivotZ, across, out } = spot.plane;
    const yaw = Math.atan2(camX - pivotX, camZ - pivotZ);
    // (three's rotation.y = yaw: local x is (cos, 0, -sin), local z is (sin, 0, cos))
    return {
      x: pivotX + Math.cos(yaw) * across + Math.sin(yaw) * out,
      y: spot.world.y,
      z: pivotZ - Math.sin(yaw) * across + Math.cos(yaw) * out,
      yaw,
    };
  }
  const { x, y, z } = spot.world;
  return { x, y, z, yaw: Math.atan2(camX - x, camZ - z) };
}
