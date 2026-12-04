// The definition a published (uploaded) NPC is stored as: what is written, and what is read back.
import { ACTOR_ROW_ROLES, type ActorRowRole, type ActorView } from "./actorSheets";
import type { Body } from "./heights";

export const MAX_ACTOR_ROWS = 32;
export const MAX_ACTOR_COLUMNS = 8;
// the sheet's world height (in wall heights): its size on the map
export const ACTOR_HEIGHT_MIN = 0.1;
export const ACTOR_HEIGHT_MAX = 4;

export type DiffuseFile = "diffuse.png" | "diffuse.webp";

export interface ActorDefinition {
  name: string;
  width: number;
  height: number;
  worldHeight: number;
  cols: number;
  roles: ActorRowRole[];
  directions: ActorView[];
  offsets: [number, number][];
  hasNormal: boolean;
  // File name of the colour map in the revision folder; missing in old revisions = "diffuse.png".
  diffuseFile?: DiffuseFile;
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
      d.roles.filter(role => role === "hit").length > 1 || d.roles.filter(role => role === "wreck").length > 1 ||
      !Array.isArray(d.directions) || d.directions.length !== 8 ||
      !d.directions.every(view => view && Number.isInteger(view.col) && view.col >= 0 && view.col < d.cols &&
        typeof view.mirror === "boolean") ||
      !Array.isArray(d.offsets) || d.offsets.length !== d.cols * d.roles.length ||
      !d.offsets.every(offset => Array.isArray(offset) && offset.length === 2 &&
        offset.every(n => Number.isInteger(n) && Math.abs(n) <= 2048)) ||
      typeof d.hasNormal !== "boolean" ||
      (d.diffuseFile !== undefined && d.diffuseFile !== "diffuse.png" && d.diffuseFile !== "diffuse.webp")) return;
  return d;
}

// what publishing writes for a draft (the colour map's file name is added once it is encoded)
export function actorDefinitionOf(draft: Omit<ActorDefinition, "hasNormal" | "diffuseFile"> & { normal: unknown }): ActorDefinition {
  const { name, width, height, cols, roles, directions, worldHeight } = draft;
  const offsets = Array.from({ length: cols * roles.length }, (_, index): [number, number] => draft.offsets[index] ?? [0, 0]);
  return { name: name.trim(), width, height, cols, roles, directions, offsets, worldHeight, hasNormal: !!draft.normal };
}

// everything of the NPC's type that follows its size: the drawn height (and so the shadow and what a shot hits),
// the eyes and the lowest opening it fits through
export const sharedActorSize = (d: Pick<ActorDefinition, "worldHeight">, body: Body) =>
  ({ height: d.worldHeight, eyeHeight: d.worldHeight * 0.8, body: { ...body, headroom: Math.min(d.worldHeight, 1) } });
