// A saved game: the base (Meta) as it was then, and the run it was in - where the party stood, and what had become of the
// levels. Versioned; one that can't be read is left out of the list. Pure.
import type { ActorState } from "../actors";
import type { AttachmentRecord } from "../attachmentState";
import type { DroppedItem } from "../dropItem";
import type { ReadyAt } from "../handCooldown";
import type { Meta } from "../meta";
import type { OperableState } from "../operables";
import type { ShipOffer } from "../ships";
import type { StoryStat } from "../story/storyCrew";
import type { Effect } from "../statusEffects";
import type { Crewmate, Direction, GameMap, Vec2 } from "../types";
import type { ShipMood } from "../variation";
import type { AtmosphereSave } from "../atmosphere";
import type { WorldId } from "../worlds";

export const SAVE_VERSION = 1;

/** A crewmate's own numbers; the name, role and the rest come from the world's crew. */
export type CrewSave = Pick<Crewmate, "id" | "hp" | "maxHp" | "en" | "maxEn" | "o2" | "maxO2">;

/** The run. Its times are the game clock's, which goes on from `now` when it is loaded. */
export interface RunSave {
  now: number;
  seed: number;
  map: string;
  pos: Vec2;
  dir: Direction;
  elevation: number;
  crew: CrewSave[];
  benched: CrewSave[];
  timedStats: { who: string; stat: StoryStat; delta: number; endsAt: number }[];
  readyAt: ReadyAt;
  effects: Record<string, Effect[]>;
  spells: Record<string, { at: number; ms: number }>;
  light?: { spellId: string; remainingMs: number; durationMs: number };
  // what the levels keep once left (keys by seed, map and index)
  looted: string[];
  revealed: string[];
  drops: DroppedItem[];
  killed: string[];
  wisps: string[];
  salamanders: string[];
  flags: string[];
  fired: string[];
  attachments: [string, AttachmentRecord][];
  carried: [string, boolean][];
  // the level the party is on
  openDoors: string[];
  operables: OperableState;
  actorsKey: string;
  // who the indices of `actors` and `operables` mean: the identities in the played map's lists (none in the first saves)
  uids?: { actors: (string | undefined)[]; items: (string | undefined)[] };
  actors: ActorState[];
  arrivals: [number, number][];
  nextSpawn: number;
  dusk: number;
  air?: AtmosphereSave;
  // the ship
  alert: number;
  alertLevel: number;
  stance: "dormant" | "fooled" | "hostile" | null;
  fixtures: { turrets?: "ally" | "off" | "hostile"; cameras?: "off" | "hostile" };
  powerOn: boolean;
  lightsUp: boolean;
  runStart: number;
}

export interface SaveGame {
  v: typeof SAVE_VERSION;
  id: string;
  kind: "auto" | "manual";
  // when it was made (Date.now())
  at: number;
  world: WorldId;
  mapName: string;
  // the map as a link names it (?map=), and a play mode the link asked for (?mode=)
  urlMap: string;
  mode?: string;
  // whether the enemies and traps were on (see playMode.ts)
  playing: boolean;
  ship: ShipOffer | null;
  mood: Partial<ShipMood>;
  meta: Meta;
  run: RunSave;
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const LISTS = ["crew", "benched", "timedStats", "looted", "revealed", "drops", "killed", "wisps", "salamanders", "flags", "fired",
  "attachments", "carried", "openDoors", "actors", "arrivals"] as const;
const NUMBERS = ["now", "seed", "elevation", "nextSpawn", "dusk", "alert", "alertLevel", "runStart"] as const;

/** The save, or null: damaged, or made by a newer game. */
export function parseSave(value: unknown): SaveGame | null {
  if (!record(value) || value.v !== SAVE_VERSION || typeof value.id !== "string" || typeof value.at !== "number") return null;
  const { run, meta } = value;
  if (!record(run) || !record(meta) || typeof value.urlMap !== "string" || (value.world !== "fantasy" && value.world !== "scifi")) return null;
  if (!LISTS.every(key => Array.isArray(run[key])) || !NUMBERS.every(key => Number.isFinite(run[key]))) return null;
  if (!record(run.pos) || !record(run.operables) || !record(run.effects) || !record(run.spells) || !record(run.readyAt) || !record(run.fixtures)) return null;
  if (typeof run.map !== "string" || !Array.isArray(meta.weapons) || !record(meta.loadout)) return null;
  return value as unknown as SaveGame;
}

export const crewSave = ({ id, hp, maxHp, en, maxEn, o2, maxO2 }: Crewmate): CrewSave =>
  ({ id, hp, maxHp, en, maxEn, ...(o2 === undefined ? {} : { o2 }), ...(maxO2 === undefined ? {} : { maxO2 }) });

/** The saved members in their order; one the world has no more is left out. A member made hardier since then has the
 * new health, as hurt as it was. */
export const restoredCrew = (saved: readonly CrewSave[], roster: readonly Crewmate[]): Crewmate[] =>
  saved.flatMap(member => {
    const known = roster.find(({ id }) => id === member.id);
    if (!known) return [];
    const hardier = known.maxHp > member.maxHp && { maxHp: known.maxHp, hp: Math.ceil(member.hp * known.maxHp / member.maxHp) };
    return [{ ...known, ...member, ...hardier }];
  });

/**
 * The base to go back to: the save's, but what belongs to the other world stays as it is now. `worldOf`: a map's world,
 * if it is known (an unknown map's automap goes with the save).
 */
export function mergeMeta(saved: Meta, current: Meta, world: WorldId, worldOf: (map: string) => WorldId | undefined): Meta {
  const ours = <T>(then: Partial<Record<WorldId, T>> | undefined, now: Partial<Record<WorldId, T>> | undefined) => {
    const next = { ...now };
    if (then?.[world] === undefined) delete next[world];
    else next[world] = then[world];
    return next;
  };
  const theirs = Object.entries(current.automap ?? {}).filter(([map]) => (worldOf(map) ?? world) !== world);
  const next: Meta = {
    ...saved,
    storyStates: ours(saved.storyStates, current.storyStates),
    party: ours(saved.party, current.party),
    automap: { ...Object.fromEntries(theirs), ...saved.automap },
  };
  // (the fantasy story's old place)
  const older = (world === "fantasy" ? saved : current).storyState;
  if (older) next.storyState = older;
  else delete next.storyState;
  return next;
}

/**
 * A new game's base: this world's story, party, map, weapons and belongings are gone, the other world's stay (its crew
 * and weapons too). `own`: whether a crewmate, a weapon type or a map is this world's. The starting weapons are given
 * when it is read (see meta.ts).
 */
export function newGameMeta(current: Meta, world: WorldId, own: Record<"crew" | "weapon" | "map", (id: string) => boolean>): Meta {
  const theirs = <T>(all: Record<string, T> | undefined, mine: (id: string) => boolean) =>
    Object.fromEntries(Object.entries(all ?? {}).filter(([id]) => !mine(id)));
  const next: Meta = {
    ...current,
    credits: 0,
    story: [],
    weapons: current.weapons.filter(({ type }) => !own.weapon(type)),
    loadout: theirs(current.loadout, own.crew),
    active: theirs(current.active, own.crew),
    storyStates: theirs(current.storyStates, id => id === world),
    party: theirs(current.party, id => id === world),
    automap: theirs(current.automap, own.map),
  };
  // (the backpack is the one being played)
  delete next.inventory;
  if (world === "fantasy") {
    delete next.storyState;
    delete next.workshop;
  } else Object.assign(next, { stash: {}, depth: 0, runs: 0 });
  return next;
}

export const AUTOSAVES_KEPT = 3;

/** The autosaves of a world to drop, so that the newest few stay. */
export const outdatedAutosaves = (saves: readonly Pick<SaveGame, "id" | "kind" | "at" | "world">[], world: WorldId): string[] =>
  saves.filter(save => save.kind === "auto" && save.world === world).sort((a, b) => b.at - a.at).slice(AUTOSAVES_KEPT).map(({ id }) => id);

/** Which NPCs a map has: where these are the same, a level's saved NPCs are put back just as they were. */
export const actorsKeyOf = (map: Pick<GameMap, "actors" | "creatures">): string => {
  const text = JSON.stringify([map.actors ?? [], map.creatures ?? []]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return `${text.length}:${hash >>> 0}`;
};
