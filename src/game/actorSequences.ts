// Each animation of an actor sheet as one list of rows, in playing order (a row
// may come more than once: walking "2,1,3,1").
import type { ActorRowRole, ActorSheetLayout } from "./actorSheets";

export const SEQUENCE_ROLES = ["idle", "walk", "attack", "hit", "die", "wreck", "hang"] as const;
export type SequenceRole = typeof SEQUENCE_ROLES[number];
export type ActorSequences = Partial<Record<SequenceRole, number[]>>;
export const MAX_SEQUENCE = 128;
export const singleSequence = (role: SequenceRole) => role === "wreck" || role === "hang";

const one = (row: number | undefined) => row === undefined ? [] : [row];

export function sequenceOf(layout: ActorSheetLayout, role: SequenceRole): number[] {
  switch (role) {
    case "idle": return layout.idleRows ?? [layout.idleRow];
    case "walk": return layout.walkRows;
    case "attack": return layout.shootRows ?? one(layout.shootRow);
    case "hit": return layout.hitRows ?? one(layout.hitRow);
    case "die": return layout.dieRows ?? [];
    case "wreck": return one(layout.wreckRow);
    case "hang": return one(layout.hangRow);
  }
}

// An empty list takes the animation away (idle keeps its row, walking falls back to it).
export function withSequence<T extends ActorSheetLayout>(layout: T, role: SequenceRole, rows: number[]): T {
  const first = rows[0], list = rows.length ? rows : undefined, more = rows.length > 1 ? rows : undefined;
  switch (role) {
    case "idle": return { ...layout, idleRow: first ?? layout.idleRow, idleRows: more };
    case "walk": return { ...layout, walkRows: list ?? [layout.idleRow] };
    case "attack": return { ...layout, shootRow: first, shootRows: more };
    case "hit": return { ...layout, hitRow: first, hitRows: more };
    case "die": return { ...layout, dieRows: list };
    case "wreck": return { ...layout, wreckRow: first };
    case "hang": return { ...layout, hangRow: first };
  }
}

export const sequencesOf = (layout: ActorSheetLayout): ActorSequences =>
  Object.fromEntries(SEQUENCE_ROLES.flatMap(role => sequenceOf(layout, role).length ? [[role, sequenceOf(layout, role)]] : []));

// One role a row, as older versions of the game read a published NPC.
export function rolesOf(sequences: ActorSequences, rows: number): ActorRowRole[] {
  const roles: ActorRowRole[] = Array.from({ length: rows }, () => "unused");
  for (const role of SEQUENCE_ROLES) {
    const used = sequences[role] ?? [];
    for (const row of role === "idle" || role === "hit" || singleSequence(role) ? used.slice(0, 1) : used) {
      if (roles[row] === "unused") roles[row] = role;
    }
  }
  return roles;
}

export const sequencesValid = (value: unknown, rows: number): value is ActorSequences =>
  !!value && typeof value === "object" && Object.entries(value).every(([role, list]) =>
    SEQUENCE_ROLES.includes(role as SequenceRole) && Array.isArray(list) && list.length <= MAX_SEQUENCE &&
    list.every(row => Number.isInteger(row) && row >= 0 && row < rows));

// "4, 5" (rows counted from 1) as row indices; undefined: not a list of this sheet's rows
export function parseRows(text: string, rows: number): number[] | undefined {
  const parts = text.trim() ? text.split(",") : [];
  const list = parts.map(part => part.trim() ? Number(part) - 1 : NaN);
  return list.length <= MAX_SEQUENCE && list.every(row => Number.isInteger(row) && row >= 0 && row < rows) ? list : undefined;
}

// The row of a pose that plays once from its start (an attack, a hit): the rows
// share the pose's time, a long list lengthens it. Undefined: it is over.
export function poseRow(rows: readonly number[], elapsed: number, poseMs: number, frameMs: number): number | undefined {
  const length = Math.max(poseMs, rows.length * frameMs);
  return rows.length && elapsed >= 0 && elapsed < length ? rows[Math.floor(elapsed / length * rows.length)] : undefined;
}
