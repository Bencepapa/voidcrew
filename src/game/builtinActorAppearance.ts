import type { ActorType } from "./actors";
import { sizedBody } from "./actorSize";
import { readActorStats, type ActorStats } from "./actorStats";
import { record } from "./builtinMediaIndex";
import { defaultActorView, type ActorSheetLayout, type ActorView } from "./actorSheets";
import { NEUTRAL_CALM_MS } from "./neutralActors";
import { actorElevationValid } from "./sharedActorDefinition";
import { readActorSockets } from "./actorAttachments";
import { readActorAttachmentFields, type ActorAttachmentFields } from "./actorAttachmentFields";

export const ACTOR_FILE_ROLES = ["diffuse", "normal", "emissive", "mask"] as const;
export type ActorFileRole = typeof ACTOR_FILE_ROLES[number];
export type ActorFiles = Partial<Record<ActorFileRole, string>> & { diffuse: string };
export type FrameOffset = [number, number];
export interface ActorAppearance extends ActorAttachmentFields {
  name: string;
  height: number;
  cellAspect: number;
  layout: ActorSheetLayout;
  alignment?: { cell: [number, number]; offsets: FrameOffset[] };
  // how high it flies (wall heights, 0: it walks) and whether it's neutral until attacked; missing: as the code
  // has it (ActorType.elevation / neutral)
  elevation?: number;
  neutral?: boolean;
  // whether it fills its cell alone (ActorType.wide); missing: as the code has it
  wide?: boolean;
  // a decor creature (ActorType.ambient); missing: as the code has it
  ambient?: boolean;
  // behaviour, combat values and drops (see actorStats.ts); missing: as the code has them
  stats?: ActorStats;
}

export const actorSingleRows = ["idleRow", "shootRow", "hitRow", "wreckRow", "hangRow", "callRow"] as const;
export const actorMultiRows = ["walkRows", "shootRows", "dieRows", "idleRows", "hitRows"] as const;
const positive = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const integer = (n: unknown, min: number, max: number): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max;
const pair = (value: unknown, valid: (n: unknown) => boolean): value is FrameOffset =>
  Array.isArray(value) && value.length === 2 && value.every(valid);

export function actorAppearance(type: ActorType, factor: number, alignment?: ActorAppearance["alignment"]): ActorAppearance {
  const { name, height, cellAspect, cols, rows, idleRow, idleRows, hitRows, walkRows, shootRow, shootRows, hitRow, dieRows, wreckRow, hangRow, callRow, directions } = type;
  return {
    name, height: height * factor, cellAspect,
    layout: { cols, rows, idleRow, idleRows, hitRows, walkRows, shootRow, shootRows, hitRow, dieRows, wreckRow, hangRow, callRow, directions },
    ...(alignment && { alignment: { cell: alignment.cell, offsets: alignment.offsets.slice(0, cols * rows) } }),
    ...(type.elevation ? { elevation: type.elevation } : {}), ...(type.neutral ? { neutral: true } : {}),
    ...(type.wide ? { wide: true } : {}), ...(type.ambient ? { ambient: true } : {}),
    ...readActorAttachmentFields(type, type),
  };
}

export function readActorAppearance(raw: unknown): ActorAppearance | undefined {
  const fields = record(raw), layout = record(fields?.layout);
  if (!fields || !layout || typeof fields.name !== "string" || !fields.name.trim() || fields.name.length > 100 ||
      !positive(fields.height) || !positive(fields.cellAspect) || !integer(layout.cols, 1, 16) || !integer(layout.rows, 1, 64)) return;
  const { cols, rows, idleRow, walkRows } = layout;
  const row = (n: unknown): n is number => integer(n, 0, rows - 1);
  const sequence = (value: unknown): value is number[] => Array.isArray(value) && value.length <= 128 && value.every(row);
  if (!row(idleRow) || !sequence(walkRows) || !walkRows.length) return;
  const result: ActorSheetLayout = { cols, rows, idleRow, walkRows };
  for (const key of actorSingleRows.slice(1)) {
    const value = layout[key];
    if (value === undefined) continue;
    if (!row(value)) return;
    result[key] = value;
  }
  for (const key of actorMultiRows.slice(1)) {
    if (layout[key] === undefined) continue;
    if (!sequence(layout[key])) return;
    result[key] = layout[key];
  }
  if (layout.directions !== undefined) {
    if (!Array.isArray(layout.directions) || layout.directions.length !== 8) return;
    const directions: ActorView[] = [];
    for (const value of layout.directions) {
      const view = record(value);
      if (!view || !integer(view.col, 0, cols - 1) || typeof view.mirror !== "boolean") return;
      directions.push({ col: view.col, mirror: view.mirror });
    }
    result.directions = directions;
  }
  let alignment: ActorAppearance["alignment"];
  if (fields.alignment !== undefined) {
    const fix = record(fields.alignment);
    if (!fix || !pair(fix.cell, positive) || !Array.isArray(fix.offsets) || fix.offsets.length > cols * rows ||
        !fix.offsets.every(offset => pair(offset, n => integer(n, -8192, 8192)))) return;
    alignment = { cell: fix.cell, offsets: fix.offsets };
  }
  if (fields.elevation !== undefined && !actorElevationValid(fields.elevation)) return;
  if (fields.neutral !== undefined && typeof fields.neutral !== "boolean") return;
  if (fields.wide !== undefined && typeof fields.wide !== "boolean") return;
  if (fields.ambient !== undefined && typeof fields.ambient !== "boolean") return;
  const stats = readActorStats(fields.stats);
  return {
    ...(stats ? { stats } : {}),
    name: fields.name, height: fields.height, cellAspect: fields.cellAspect, layout: result, alignment,
    ...(fields.elevation !== undefined ? { elevation: fields.elevation } : {}),
    ...(fields.neutral !== undefined ? { neutral: fields.neutral } : {}),
    ...(fields.wide !== undefined ? { wide: fields.wide } : {}),
    ...(fields.ambient !== undefined ? { ambient: fields.ambient } : {}),
    ...readActorAttachmentFields(fields, result),
  };
}

export function actorGridAllowsZones(type: ActorType, layout: ActorSheetLayout) {
  const zoneColumns = (zones: readonly (readonly unknown[])[]) => zones.reduce((max, column, index) => column.length ? index + 1 : max, 0);
  const requiredCols = Math.max(0, ...type.crits.map(crit => zoneColumns(crit.zones)), zoneColumns(type.glow?.zones ?? []));
  const fixedRows = [type.watcher?.watchRow, type.watcher?.alarmRow, type.hop?.takeoffRow, type.hop?.airRow];
  return (layout.cols === type.cols || layout.cols >= requiredCols) &&
    (layout.rows === type.rows || fixedRows.every(row => row === undefined || row < layout.rows));
}

export function applyActorAppearance(type: ActorType, factor: number, appearance: ActorAppearance, sheetFiles: ActorFiles): ActorType | undefined {
  if (!actorGridAllowsZones(type, appearance.layout)) return;
  const { name, height, cellAspect, layout, elevation, neutral, wide, ambient } = appearance;
  // Explicit optional slots clear the base layout when removed by the editor.
  // a new height takes the eyes and the lowest opening it fits through along (a hung fixture's eyes are
  // measured from the floor: those stay)
  const ratio = Math.round(height / factor / type.height * 1e6) / 1e6;
  const sized = ratio === 1 || type.ceiling ? {} : { eyeHeight: type.eyeHeight * ratio, body: sizedBody(type.body, ratio) };
  return {
    ...type, ...sized, shootRow: undefined, shootRows: undefined, hitRow: undefined, idleRows: undefined, hitRows: undefined, dieRows: undefined, wreckRow: undefined,
    hangRow: undefined, callRow: undefined, directions: undefined, ...layout, name, height: height / factor, cellAspect, sheetFiles,
    ...(elevation !== undefined ? { elevation: elevation || undefined } : {}),
    // (neutral wins over harmless: it fights back instead of fleeing)
    ...(neutral === true ? { neutral: type.neutral ?? { calmMs: NEUTRAL_CALM_MS }, passive: undefined } : neutral === false ? { neutral: undefined } : {}),
    ...(wide !== undefined ? { wide: wide || undefined } : {}),
    // (a decor creature behaves as a harmless one)
    ...(ambient === true ? { ambient: true, neutral: undefined, passive: type.passive ?? { fleeMs: 7000, fleeSpeed: 2.2 }, damage: [0, 0] as [number, number] }
      : ambient === false ? { ambient: undefined } : {}),
    ...readActorAttachmentFields({
      sockets: appearance.sockets ?? type.sockets,
      attachments: appearance.attachments ?? type.attachments,
      effects: appearance.effects ?? type.effects,
    }, layout),
  };
}

type SocketLayout = ActorSheetLayout & Pick<ActorAttachmentFields, "sockets">;

export function resizeActorLayout(layout: SocketLayout, cols: number, rows: number): SocketLayout {
  const next = { ...layout, cols, rows, idleRow: Math.min(layout.idleRow, rows - 1) };
  for (const key of actorSingleRows.slice(1)) if ((layout[key] ?? -1) >= rows) delete next[key];
  for (const key of actorMultiRows) if (layout[key]) next[key] = layout[key].filter(row => row < rows);
  for (const key of ["idleRows", "hitRows"] as const) if (next[key] && next[key].length < 2) delete next[key];
  if (!next.walkRows.length) next.walkRows = [next.idleRow];
  if (layout.directions?.some(direction => direction.col >= cols)) {
    next.directions = layout.directions.map((direction, sector) => direction.col < cols ? direction : defaultActorView(cols, sector));
  }
  if (layout.sockets) next.sockets = readActorSockets(layout.sockets, next);
  return next;
}
