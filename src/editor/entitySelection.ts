// Group entity selection (EDITOR_UI_PLAN.md 17.1, 17.5): which props, items,
// actors, lights, smokes, sounds and decals are selected, the ones in a set of
// cells, stable ids that find them again after their indices moved, and
// deleting many at once. Pure logic on MapFile: no React, no DOM.
import type { MapFile } from "../game/mapFormat";
import type { Vec2 } from "../game/types";

export type EntityKind = "prop" | "item" | "actor" | "light" | "smoke" | "sound" | "decal";
export interface EntityRef {
  kind: EntityKind;
  index: number;
}

// the kinds in their stable order, and the map file's list of each
export const ENTITY_KINDS: readonly EntityKind[] = ["prop", "item", "actor", "light", "smoke", "sound", "decal"];
const LIST = {
  prop: "props",
  item: "items",
  actor: "actors",
  light: "lights",
  smoke: "smokes",
  sound: "sounds",
  decal: "decals",
} as const satisfies Record<EntityKind, keyof MapFile>;

interface Placed {
  x: number;
  y: number;
  id?: string;
}

function listOf(file: MapFile, kind: EntityKind): Placed[] {
  return (file[LIST[kind]] as Placed[] | undefined) ?? [];
}

const keyOf = (r: EntityRef) => `${r.kind}:${r.index}`;
const compareRefs = (a: EntityRef, b: EntityRef) =>
  ENTITY_KINDS.indexOf(a.kind) - ENTITY_KINDS.indexOf(b.kind) || a.index - b.index;

// An immutable set of refs: every change returns a new selection.
export interface EntitySelection {
  readonly keys: ReadonlySet<string>;
}

export const emptySelection = (): EntitySelection => ({ keys: new Set() });

export function selectionOf(refs: readonly EntityRef[]): EntitySelection {
  return addEntities(emptySelection(), refs);
}

export function hasEntity(sel: EntitySelection, ref: EntityRef): boolean {
  return sel.keys.has(keyOf(ref));
}

export function addEntities(sel: EntitySelection, refs: readonly EntityRef[]): EntitySelection {
  const keys = new Set(sel.keys);
  for (const r of refs) keys.add(keyOf(r));
  return { keys };
}

export function removeEntities(sel: EntitySelection, refs: readonly EntityRef[]): EntitySelection {
  const keys = new Set(sel.keys);
  for (const r of refs) keys.delete(keyOf(r));
  return { keys };
}

export function toggleEntity(sel: EntitySelection, ref: EntityRef): EntitySelection {
  return hasEntity(sel, ref) ? removeEntities(sel, [ref]) : addEntities(sel, [ref]);
}

// the selected refs: by kind (ENTITY_KINDS order), then index
export function listEntities(sel: EntitySelection): EntityRef[] {
  return [...sel.keys]
    .map((k) => {
      const [kind, index] = k.split(":");
      return { kind: kind as EntityKind, index: Number(index) };
    })
    .sort(compareRefs);
}

export function countByKind(sel: EntitySelection): Partial<Record<EntityKind, number>> {
  const out: Partial<Record<EntityKind, number>> = {};
  for (const r of listEntities(sel)) out[r.kind] = (out[r.kind] ?? 0) + 1;
  return out;
}

// the entities standing in the cells, in stable order; hidden (or locked) kinds left out
export function entitiesInCells(file: MapFile, cells: readonly Vec2[], hidden?: ReadonlySet<EntityKind>): EntityRef[] {
  const inside = new Set(cells.map((c) => `${c.x},${c.y}`));
  const out: EntityRef[] = [];
  for (const kind of ENTITY_KINDS) {
    if (hidden?.has(kind)) continue;
    listOf(file, kind).forEach((e, index) => {
      if (inside.has(`${e.x},${e.y}`)) out.push({ kind, index });
    });
  }
  return out;
}

// every string in the file: a new id must not be one of them, or it could
// take over a `with` / `without` link or an operable target that matched
// nothing so far, or clash with a door's or chance wall's id
function stringsIn(value: unknown, out: Set<string>): Set<string> {
  if (typeof value === "string") out.add(value);
  else if (Array.isArray(value)) for (const v of value) stringsIn(v, out);
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) stringsIn(v, out.add(k));
  return out;
}

const validRef = (file: MapFile, r: EntityRef) => r.index >= 0 && r.index < listOf(file, r.kind).length;

// Each referred entity gets a stable id: one it has is kept, a new one is
// unique across the whole file. Returns a new file (the input is untouched)
// and the ids in the order of `refs`.
export function ensureIds(file: MapFile, refs: readonly EntityRef[]): { file: MapFile; ids: string[] } {
  const taken = stringsIn(file, new Set());
  const next: MapFile = { ...file };
  const copied = new Set<EntityKind>();
  const counters = new Map<EntityKind, number>();
  const ids = refs.map((r) => {
    if (!validRef(file, r)) throw new Error(`no ${r.kind} ${r.index} in the map`);
    const own = listOf(next, r.kind)[r.index].id;
    if (own) return own;
    let n = counters.get(r.kind) ?? 1;
    while (taken.has(`${r.kind}-${n}`)) n++;
    const id = `${r.kind}-${n}`;
    counters.set(r.kind, n + 1);
    taken.add(id);
    if (!copied.has(r.kind)) {
      copied.add(r.kind);
      (next as unknown as Record<string, unknown>)[LIST[r.kind]] = [...listOf(next, r.kind)];
    }
    const list = listOf(next, r.kind);
    list[r.index] = { ...list[r.index], id };
    return id;
  });
  return { file: next, ids };
}

// the entities with these ids, wherever they are now (unknown ids are left out); in stable order
export function resolveIds(file: MapFile, ids: readonly string[]): EntityRef[] {
  const wanted = new Set(ids);
  const out: EntityRef[] = [];
  for (const kind of ENTITY_KINDS) {
    listOf(file, kind).forEach((e, index) => {
      if (e.id !== undefined && wanted.has(e.id)) out.push({ kind, index });
    });
  }
  return out;
}

// All the refs removed at once (indices refer to the file as given); a list
// left empty is dropped from the file. The input is untouched.
export function deleteEntities(file: MapFile, refs: readonly EntityRef[]): MapFile {
  const gone = new Set(refs.map(keyOf));
  const next: MapFile = { ...file };
  for (const kind of ENTITY_KINDS) {
    const list = listOf(file, kind);
    if (!refs.some((r) => r.kind === kind)) continue;
    const kept = list.filter((_, index) => !gone.has(keyOf({ kind, index })));
    if (kept.length) (next as unknown as Record<string, unknown>)[LIST[kind]] = kept;
    else delete next[LIST[kind]];
  }
  return next;
}
