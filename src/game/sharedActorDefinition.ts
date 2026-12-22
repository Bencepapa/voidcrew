// The definition a published (uploaded) NPC is stored as: what is written, and what is read back.
import { ACTOR_ROW_ROLES, MAX_ACTOR_COLUMNS, MAX_ACTOR_ROWS, type ActorRowRole, type ActorView } from "./actorSheets";
import { sequencesValid, type ActorSequences } from "./actorSequences";
import { readActorStats, type ActorStats } from "./actorStats";
import { validOneRowActor, type OneRowActor } from "./oneRowActor";
import type { Body } from "./heights";
import { readActorAttachmentFields, type ActorAttachmentFields } from "./actorAttachmentFields";

export { MAX_ACTOR_COLUMNS, MAX_ACTOR_ROWS } from "./actorSheets";
// the sheet's world height (in wall heights): its size on the map
export const ACTOR_HEIGHT_MIN = 0.1;
export const ACTOR_HEIGHT_MAX = 4;
// how high an NPC may fly (wall heights; 0: it walks - see flight.ts)
export const ACTOR_ELEVATION_MAX = 4;

export type DiffuseFile = "diffuse.png" | "diffuse.webp";

export interface ActorDefinition extends ActorAttachmentFields {
  name: string;
  width: number;
  height: number;
  worldHeight: number;
  cols: number;
  roles: ActorRowRole[];
  // each animation as a list of rows, in playing order (missing: as the roles say)
  sequences?: ActorSequences;
  oneRow?: OneRowActor;
  directions: ActorView[];
  offsets: [number, number][];
  hasNormal: boolean;
  // a cover mask beside the sheet (mask.png, see actorMask.ts)
  hasMask?: boolean;
  // File name of the colour map in the revision folder; missing in old revisions = "diffuse.png".
  diffuseFile?: DiffuseFile;
  // how high it flies (wall heights; missing = 0, it walks - see flight.ts)
  elevation?: number;
  // neutral until attacked (missing = harmless, it flees when hit - see neutralActors.ts)
  neutral?: boolean;
  // wide: it fills its cell alone (missing = two share a cell - see cellSlots.ts)
  wide?: boolean;
  // a decor creature (a butterfly): not targetable, blocks nobody, never fights (missing = not)
  ambient?: boolean;
  // behaviour, combat values and drops set in the Asset Manager (see actorStats.ts)
  stats?: ActorStats;
}

export const diffuseFileOf = (d: Pick<ActorDefinition, "diffuseFile">): DiffuseFile => d.diffuseFile ?? "diffuse.png";

export function actorGridValid(width: number, height: number, cols: number, rows: number) {
  return Number.isInteger(cols) && cols >= 1 && cols <= MAX_ACTOR_COLUMNS &&
    Number.isInteger(rows) && rows >= 1 && rows <= MAX_ACTOR_ROWS &&
    Number.isInteger(width) && width > 0 && width <= 2048 && width % cols === 0 &&
    Number.isInteger(height) && height > 0 && height <= 2048 && height % rows === 0;
}

export function readActorDefinition(raw: unknown): ActorDefinition | undefined {
  if (!raw || typeof raw !== "object") return;
  const d = raw as ActorDefinition;
  if (typeof d.name !== "string" || !d.name.trim() || d.name.length > 100 ||
      !Number.isFinite(d.worldHeight) || d.worldHeight < ACTOR_HEIGHT_MIN || d.worldHeight > ACTOR_HEIGHT_MAX ||
      !Array.isArray(d.roles) || !actorGridValid(d.width, d.height, d.cols, d.roles.length) ||
      !d.roles.every(role => ACTOR_ROW_ROLES.includes(role)) ||
      d.roles.filter(role => role === "idle").length !== 1 ||
      d.roles.filter(role => role === "hit").length > 1 || d.roles.filter(role => role === "hang").length > 1 || d.roles.filter(role => role === "wreck").length > 1 ||
      (d.sequences !== undefined && !sequencesValid(d.sequences, d.roles.length)) ||
      (d.oneRow !== undefined && (d.roles.length !== 1 || !validOneRowActor(d.oneRow, d.cols))) ||
      !Array.isArray(d.directions) || d.directions.length !== 8 ||
      !d.directions.every(view => view && Number.isInteger(view.col) && view.col >= 0 && view.col < d.cols &&
        typeof view.mirror === "boolean") ||
      !Array.isArray(d.offsets) || d.offsets.length !== d.cols * d.roles.length ||
      !d.offsets.every(offset => Array.isArray(offset) && offset.length === 2 &&
        offset.every(n => Number.isInteger(n) && Math.abs(n) <= 2048)) ||
      typeof d.hasNormal !== "boolean" ||
      (d.hasMask !== undefined && typeof d.hasMask !== "boolean") ||
      (d.diffuseFile !== undefined && d.diffuseFile !== "diffuse.png" && d.diffuseFile !== "diffuse.webp") ||
      (d.elevation !== undefined && !actorElevationValid(d.elevation)) ||
      (d.neutral !== undefined && typeof d.neutral !== "boolean") ||
      (d.wide !== undefined && typeof d.wide !== "boolean") ||
      (d.ambient !== undefined && typeof d.ambient !== "boolean")) return;
  const { sockets, attachments, effects, stats: rawStats, ...definition } = d;
  const stats = readActorStats(rawStats);
  return { ...definition, ...(stats ? { stats } : {}), ...readActorAttachmentFields({ sockets, attachments, effects }, { cols: d.cols, rows: d.roles.length }) };
}

// what publishing writes for a draft (the colour map's file name is added once it is encoded)
export function actorDefinitionOf(draft: Omit<ActorDefinition, "hasNormal" | "hasMask" | "diffuseFile"> & { normal: unknown; mask?: unknown }): ActorDefinition {
  const { name, width, height, cols, roles, sequences, directions, worldHeight, elevation, neutral, wide, ambient } = draft;
  const stats = readActorStats(draft.stats);
  const offsets = Array.from({ length: cols * roles.length }, (_, index): [number, number] => draft.offsets[index] ?? [0, 0]);
  // (the defaults are left out: a walking, harmless NPC is written as before)
  return {
    name: name.trim(), width, height, cols, roles, directions, offsets, worldHeight, ...(sequences ? { sequences } : {}), ...(draft.oneRow ? { oneRow: draft.oneRow } : {}), hasNormal: !!draft.normal, ...(draft.mask ? { hasMask: true } : {}),
    ...(elevation ? { elevation } : {}), ...(neutral ? { neutral } : {}), ...(wide ? { wide } : {}),
    ...(ambient ? { ambient } : {}), ...(stats ? { stats } : {}),
    ...readActorAttachmentFields(draft, { cols, rows: roles.length }),
  };
}

export const actorElevationValid = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= ACTOR_ELEVATION_MAX;

// everything of the NPC's type that follows its size: the drawn height (and so the shadow and what a shot hits),
// the eyes and the lowest opening it fits through
export const sharedActorSize = (d: Pick<ActorDefinition, "worldHeight">, body: Body) =>
  ({ height: d.worldHeight, eyeHeight: d.worldHeight * 0.8, body: { ...body, headroom: Math.min(d.worldHeight, 1) } });
