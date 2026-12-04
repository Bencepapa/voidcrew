// The two ways of pasting (EDITOR_UI_PLAN.md 17.3): picked entities are added to what is there, an area replaces it
// - and says first what would go. Pure logic on map files (the paste itself: areaClipboard.ts).
import type { MapFile } from "../game/mapFormat";
import type { OperableTarget } from "../game/operables";
import type { Vec2 } from "../game/types";
import { clipHasCell, collectArea, LAYER_NAMES, LOCAL_LISTS, type AreaClip, type CollectOptions, type LocalList } from "./areaClipboard";
import { ensureIds, type EntityKind, type EntityRef } from "./entitySelection";
import { PROP_TYPES } from "../game/props";
import { OPERABLE_PROPS } from "../game/operables";

const LIST: Record<EntityKind, LocalList> = { prop: "props", item: "items", actor: "actors", light: "lights", smoke: "smokes", sound: "sounds", decal: "decals" };
// the entity a target of this kind addresses
const ADDRESSED: Partial<Record<OperableTarget["kind"], EntityKind>> = { emitter: "smoke", sound: "sound", spawn: "actor", item: "item" };

type Entry = { x: number; y: number; id?: string; prop?: string; operable?: { targets?: Record<string, unknown>[] } };
const entries = (file: MapFile, key: LocalList) => ((file as unknown as Record<string, Entry[] | undefined>)[key] ?? []);

// The picked entities as a clip, or null when there is none to take. Their links go on as in an area copy: a
// target that is copied along is worked by the copy, any other stays the old one.
export function collectEntities(file: MapFile, refs: readonly EntityRef[], options: CollectOptions = {}): AreaClip | null {
  // (a lift's button belongs to the lift)
  const picked = refs.filter((r) => {
    const e = entries(file, LIST[r.kind])[r.index] as (Entry & { action?: string }) | undefined;
    return e && !(r.kind === "decal" && e.action === "lift");
  });
  if (!picked.length) return null;
  const has = (kind: EntityKind, index: number) => picked.some((r) => r.kind === kind && r.index === index);

  // a target naming a picked thing by its cell is made to name it by id (given to the copy of the map only)
  let work = structuredClone(file);
  for (const source of picked) {
    const targets = entries(work, LIST[source.kind])[source.index].operable?.targets ?? [];
    for (let t = 0; t < targets.length; t++) {
      const target = targets[t] as { kind: OperableTarget["kind"]; x?: number; y?: number; index?: number; id?: string; area?: unknown };
      const kind = ADDRESSED[target.kind];
      if (!kind || target.id || target.area || target.x === undefined) continue;
      const here = entries(work, LIST[kind]).flatMap((e, i) => (e.x === target.x && e.y === target.y ? [i] : []));
      const meant = target.index === undefined ? here : here.slice(target.index, target.index + 1);
      if (meant.length !== 1 || !has(kind, meant[0])) continue;
      const made = ensureIds(work, [{ kind, index: meant[0] }]);
      work = made.file;
      const { x: _x, y: _y, index: _index, ...rest } = target;
      entries(work, LIST[source.kind])[source.index].operable!.targets![t] = { ...rest, id: made.ids[0] };
    }
  }

  const cells = picked.map((r) => entries(work, LIST[r.kind])[r.index]).map(({ x, y }) => ({ x, y }));
  // the map with only the picked things in it, copied as an area of their cells
  const only = structuredClone(work) as unknown as Record<string, unknown>;
  for (const key of LOCAL_LISTS) delete only[key];
  for (const kind of Object.keys(LIST) as EntityKind[]) {
    const kept = entries(work, LIST[kind]).filter((_, i) => has(kind, i));
    if (kept.length) only[LIST[kind]] = kept;
  }
  for (const key of ["restricted", "acoustics", "exits", "stairs", "lifts", "triggers"]) delete only[key];
  only.start = { ...file.start, x: -1, y: -1 };
  const clip = collectArea(only as unknown as MapFile, cells, options);
  if (!clip) return null;
  clip.entities = true;
  clip.layers = {};
  clip.layout = clip.layout.map((row) => ".".repeat(row.length));

  // a target in a copied cell moves only if what it works is copied too: of an entity clip that is a wall trap (doors
  // are no entities, and areas and unresolved cells keep pointing where they did)
  const isTrap = (e: Entry) => !!e.prop && !!PROP_TYPES[e.prop] && OPERABLE_PROPS[e.prop]?.kind === "emitter";
  for (const entry of [...(clip.props ?? []), ...(clip.decals ?? [])] as unknown as Entry[]) {
    for (const target of entry.operable?.targets ?? []) {
      const t = target as { kind: string; x?: number; y?: number; rel?: unknown; relArea?: unknown };
      delete t.relArea;
      const traps = t.kind === "trap" ? entries(work, "props").flatMap((e, i) => (e.x === t.x && e.y === t.y && isTrap(e) ? [i] : [])) : [];
      if (!(traps.length && traps.every((i) => has("prop", i)))) delete t.rel;
    }
  }
  return clip;
}

export interface PasteCheck {
  // cells of the clip that fall outside the map: such a paste is not made
  outside: number;
  // (entities) cells of the clip that are walls at the target: nothing can stand there
  blocked: number;
  // (an area) cells whose shape, heights or textures change, things taken away, protected cells left alone
  changed: number;
  removed: number;
  kept: number;
  // the cells that lose something
  doomed: Vec2[];
}

export function checkPaste(file: MapFile, clip: AreaClip, at: Vec2): PasteCheck {
  const check: PasteCheck = { outside: 0, blocked: 0, changed: 0, removed: 0, kept: 0, doomed: [] };
  const H = file.layout.length;
  const W = file.layout[0]?.length ?? 0;
  const protectedCells = new Set([`${file.start.x},${file.start.y}`]);
  for (const list of [file.exits, file.stairs, file.lifts]) for (const e of list ?? []) protectedCells.add(`${e.x},${e.y}`);
  const valueAt = (name: (typeof LAYER_NAMES)[number], x: number, y: number) => {
    const layer = file.layers?.[name] as { legend: Record<string, unknown>; default?: unknown; rows: string[] } | undefined;
    return layer ? (layer.legend[layer.rows[y]?.[x] ?? ""] ?? layer.default ?? null) : null;
  };
  const written = new Set<string>();
  for (let ly = 0; ly < clip.h; ly++) {
    for (let lx = 0; lx < clip.w; lx++) {
      if (!clipHasCell(clip, lx, ly)) continue;
      const x = at.x + lx;
      const y = at.y + ly;
      if (x < 0 || y < 0 || x >= W || y >= H) check.outside++;
      else if (clip.entities) {
        if (file.layout[y][x] === "W") check.blocked++;
      } else if (protectedCells.has(`${x},${y}`)) check.kept++;
      else {
        written.add(`${x},${y}`);
        if (file.layout[y][x] !== clip.layout[ly][lx] || LAYER_NAMES.some((name) => valueAt(name, x, y) !== (clip.layers[name]?.[ly * clip.w + lx] ?? valueDefault(file, name)))) check.changed++;
      }
    }
  }
  const doomed = new Set<string>();
  const lose = (x: number, y: number) => {
    if (!written.has(`${x},${y}`)) return;
    check.removed++;
    doomed.add(`${x},${y}`);
  };
  const lists = file as unknown as Record<string, { x: number; y: number }[] | undefined>;
  for (const key of LOCAL_LISTS) if (key !== "faceTextures") for (const e of lists[key] ?? []) lose(e.x, e.y);
  for (const [x, y] of file.restricted ?? []) lose(x, y);
  check.doomed = [...doomed].map((k) => k.split(",").map(Number)).map(([x, y]) => ({ x, y }));
  return check;
}

// what a layer's cell is when the clip says nothing of it
function valueDefault(file: MapFile, name: (typeof LAYER_NAMES)[number]) {
  return (file.layers?.[name] as { default?: unknown } | undefined)?.default ?? null;
}
