import { SEQUENCE_ROLES, withSequence, type ActorSequences } from "./actorSequences";
import { oneRowFrame, type OneRowActor } from "./oneRowActor";

export const ACTOR_VIEW_SECTORS = ["front", "frontLeft", "left", "backLeft", "back", "backRight", "right", "frontRight"] as const;
export const ACTOR_ROW_ROLES = ["unused", "idle", "walk", "attack", "hit", "die", "wreck", "hang"] as const;
export const MAX_ACTOR_ROWS = 32;
export const MAX_ACTOR_COLUMNS = 8;
export type ActorRowRole = typeof ACTOR_ROW_ROLES[number];

export interface ActorView {
  col: number;
  mirror: boolean;
}

export interface ActorSheetLayout {
  cols: number;
  rows: number;
  idleRow: number;
  // standing and hit as several rows (idleRow / hitRow is the first)
  idleRows?: number[];
  hitRows?: number[];
  walkRows: number[];
  shootRow?: number;
  shootRows?: number[];
  hitRow?: number;
  dieRows?: number[];
  wreckRow?: number;
  // hanging upside down at rest (a bat on a beam): it may take "hang" perches (see perchedCreatures.ts)
  hangRow?: number;
  callRow?: number;
  directions?: ActorView[];
  oneRow?: OneRowActor;
}

export function defaultActorView(cols: number, sector: number): ActorView {
  const turn = (sector % 8 + 8) % 8;
  if (cols >= 6) return { col: Math.floor(turn * cols / 8), mirror: false };
  const distance = Math.min(turn, 8 - turn);
  const col = Math.round(distance * (cols - 1) / 4);
  return { col, mirror: turn > 4 && col > 0 && col < cols - 1 };
}

export function actorView(layout: Pick<ActorSheetLayout, "cols" | "directions" | "oneRow">, angle: number): ActorView {
  if (layout.oneRow) return oneRowFrame(layout.oneRow, angle, "idle", 0);
  const step = Math.round(Math.abs(angle) / (Math.PI / 4));
  const sector = ((angle < 0 ? -step : step) % 8 + 8) % 8;
  return layout.directions?.[sector] ?? defaultActorView(layout.cols, sector);
}

// The views a figure shows going round: all eight sectors (45° apart), or, for a
// sheet with only front, side and back, the four that differ (90° apart).
export function turnViews(layout: Pick<ActorSheetLayout, "cols" | "directions" | "oneRow">): ActorView[] {
  if (layout.oneRow) return [0, Math.PI / 2, Math.PI, -Math.PI / 2].map(angle => actorView(layout, angle));
  const views = layout.directions ?? Array.from({ length: 8 }, (_, sector) => defaultActorView(layout.cols, sector));
  return new Set(views.map(view => view.col)).size > 3 ? views : views.filter((_, sector) => sector % 2 === 0);
}

export function sheetLayout(cols: number, roles: ActorRowRole[], directions?: ActorView[], sequences?: ActorSequences): ActorSheetLayout {
  const rowsFor = (role: ActorRowRole) => roles.flatMap((value, index) => value === role ? [index] : []);
  const idleRow = Math.max(0, roles.indexOf("idle"));
  const walkRows = rowsFor("walk");
  const shootRows = rowsFor("attack");
  const dieRows = rowsFor("die");
  let layout: ActorSheetLayout = {
    cols, rows: roles.length, idleRow, walkRows: walkRows.length ? walkRows : [idleRow], directions,
    shootRow: shootRows[0], shootRows: shootRows.length ? shootRows : undefined,
    hitRow: rowsFor("hit")[0], dieRows: dieRows.length ? dieRows : undefined, wreckRow: rowsFor("wreck")[0],
    hangRow: rowsFor("hang")[0],
  };
  // (written out as lists: their order and repeats say more than a role a row)
  if (sequences) for (const role of SEQUENCE_ROLES) layout = withSequence(layout, role, sequences[role] ?? []);
  return layout;
}

export const isSharedActorId = (id: string) =>
  /^(scifi|fantasy)_actor_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
