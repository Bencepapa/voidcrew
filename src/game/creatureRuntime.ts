// The game's side of the resting creatures (see perchedCreatures.ts): spawning the map's spawn table onto its
// perches at level load, and gathering what startles them (noises, doors, dropped items) between AI ticks.
import { ACTOR_TYPES, actorFromSpec, type ActorState } from "./actors";
import { attachmentContext } from "./mapEnvironment";
import type { PerchSpec } from "./perches";
import { resolvePerches, type ResolvedPerch } from "./perchPositions";
import {
  NOISE_RADIUS, creaturePoses, facingDirection, perchedRest, planCreatureSpawns, restSpot, tickRest, type Noise,
} from "./perchedCreatures";
import { PROP_TYPES } from "./props";
import type { GameMap, Vec2 } from "./types";

// the ids of the spawned creatures (past the map's actors and the reinforcements)
export const CREATURE_ID = 500000;

export interface CreatureSpawnOptions {
  // the level's scope (seed and map): the same scope, the same creatures
  scope: string;
  seed: number;
  flags: ReadonlySet<string>;
  now: number;
  texturePerches?: (texture: string) => readonly PerchSpec[] | undefined;
  // the most ambient (decor) creatures spawned (the graphics setting); the rest stay unspawned
  ambientCap?: number;
}

// The creatures of a level as it loads (rolled here only: never again while it is played) and its perches.
export function spawnCreatures(map: GameMap, options: CreatureSpawnOptions): { actors: ActorState[]; perches: ResolvedPerch[] } {
  // (a restless flier placed by hand looks for a perch too: see settlesDown)
  const placed = !!map.actors?.some((spec) => ACTOR_TYPES[spec.actor]?.restless);
  if (!map.creatures?.length && !placed) return { actors: [], perches: [] };
  const rows = (map.creatures ?? []).filter((row) => !ACTOR_TYPES[row.actor]?.wisp && !ACTOR_TYPES[row.actor]?.salamander);
  if (!rows.length && !placed) return { actors: [], perches: [] };
  const { scope, seed, flags, now, texturePerches } = options;
  const { perches } = resolvePerches(map, { seed, propTypes: PROP_TYPES, texturePerches });
  const plan = planCreatureSpawns(rows, perches, {
    scope,
    ctx: attachmentContext(map, flags),
    poses: (actor) => creaturePoses(ACTOR_TYPES[actor]),
    chanceMul: (perch) => (perch.propIndex === undefined ? 1 : map.props?.[perch.propIndex]?.chanceMul ?? 1),
  });
  let ambient = 0;
  const actors = plan.flatMap((c, i) => {
    if (!ACTOR_TYPES[c.actor]) return [];
    if (ACTOR_TYPES[c.actor].ambient && ++ambient > (options.ambientCap ?? Infinity)) return [];
    const facing = facingDirection(c.perch.facing, "S");
    const actor = actorFromSpec(map, { actor: c.actor, cell: c.perch.cell, facing, patrol: [] }, CREATURE_ID + i, now);
    const rest = perchedRest(restSpot(c.perch, c.slot, map.props), creaturePoses(ACTOR_TYPES[c.actor]), map.creatures![c.row].tags, now);
    return [{ ...actor, rest }];
  });
  return { actors, perches };
}

// A restless flier placed on the map, up in the air as the level loads: left in peace it finds itself a perch.
export function settlesDown(actor: ActorState, now: number): ActorState {
  const type = ACTOR_TYPES[actor.type];
  if (!type?.restless || actor.rest || actor.friendly || actor.patrol.length > 1) return actor;
  return { ...actor, rest: { mode: "flying", since: now, spot: null, poses: creaturePoses(type) } };
}

// What startles the creatures, gathered between ticks: the noises reported (shots, fights) and those it sees for
// itself - a door opened or shut, an item dropped.
export function createCreatureWatch() {
  const pending: Noise[] = [];
  let doors: ReadonlySet<string> | null = null;
  let drops: ReadonlySet<number> | null = null;
  return {
    noise(cell: Vec2, radius: number) {
      pending.push({ x: cell.x, y: cell.y, radius });
    },
    // a new level: what is open and lying there now is no news
    reset() {
      pending.length = 0;
      doors = null;
      drops = null;
    },
    take(openDoors: ReadonlySet<string>, lying: readonly { id: number; spec: { cell: Vec2 } }[]): Noise[] {
      const out = pending.splice(0);
      if (doors) {
        for (const key of openDoors) if (!doors.has(key)) out.push(doorNoise(key));
        for (const key of doors) if (!openDoors.has(key)) out.push(doorNoise(key));
      }
      if (drops) for (const d of lying) if (!drops.has(d.id)) out.push({ x: d.spec.cell.x, y: d.spec.cell.y, radius: NOISE_RADIUS.drop });
      doors = new Set(openDoors);
      drops = new Set(lying.map((d) => d.id));
      return out;
    },
  };
}

function doorNoise(key: string): Noise {
  const [x, y] = key.split(",").map(Number);
  return { x, y, radius: NOISE_RADIUS.door };
}

// one tick of the creatures' rest states (see tickRest) with the game's actor types
export const tickCreatures = (actors: readonly ActorState[], world: { now: number; party: Vec2 | null; noises: readonly Noise[]; perches: readonly ResolvedPerch[]; props?: GameMap["props"] }) =>
  tickRest(actors, {
    ...world,
    typeOf: (name) => ACTOR_TYPES[name],
    spotOf: (perch, slot) => restSpot(perch, slot, world.props),
  });
