import { normalizeSearch } from "../search/normalizeSearch";
import type { SharedMapHead } from "./sharedMapHeads";

export interface LocalMapRow {
  id: string;
  place: string;
  name: string;
  bundled: boolean;
  revision: number;
  origin?: SharedMapHead;
  dirty: boolean;
}

export interface MapManagerRow {
  key: string;
  place: string;
  name: string;
  source: "builtin" | "shared" | "local";
  revision: number;
  localId?: string;
  head?: SharedMapHead;
  active: boolean;
  dirty?: boolean;
  newer?: number;
}

export const MAP_TITLE_SEPARATOR = " – ";

export function splitMapTitle(title: string): { place?: string; name: string } {
  const i = title.indexOf(MAP_TITLE_SEPARATOR);
  return i > 0 ? { place: title.slice(0, i), name: title.slice(i + MAP_TITLE_SEPARATOR.length) } : { name: title };
}

export function mapManagerRows(
  locals: readonly LocalMapRow[], heads: readonly SharedMapHead[], activeId: string, noPlace: string, sharedPlace: string,
  hidden: ReadonlySet<string> = new Set(),
): MapManagerRow[] {
  const byId = new Map<string, LocalMapRow[]>();
  const latest = new Map(heads.filter(head => !hidden.has(head.id)).map(head => [head.id, head]));
  for (const local of locals) {
    const id = local.origin?.id ?? local.id;
    if (hidden.has(id)) continue;
    const group = byId.get(id) ?? [];
    group.push(local);
    byId.set(id, group);
  }
  const rows: MapManagerRow[] = [];
  for (const id of new Set([...byId.keys(), ...latest.keys()])) {
    const group = byId.get(id) ?? [];
    const head = latest.get(id);
    const ranked = group.slice().sort((a, b) => b.revision - a.revision
      || Number(b.id === activeId) - Number(a.id === activeId) || Number(b.bundled) - Number(a.bundled));
    const best = ranked[0];
    const newer = head && head.revision > (best?.revision ?? 0);
    if (head && (!best || newer)) {
      const { place, name } = splitMapTitle(head.title);
      rows.push({ key: id, place: place ?? sharedPlace, name, source: "shared", revision: head.revision, head, active: false, newer: best && newer ? head.revision : undefined });
    } else if (best) {
      rows.push(localRow(best, id, activeId, noPlace, head));
    }
    // Keep unsaved work reachable even when another revision is the main row.
    for (const local of group) {
      if ((!newer && local === best) || !local.dirty) continue;
      rows.push({ ...localRow(local, `draft:${local.id}`, activeId, noPlace), source: "local", head: undefined });
    }
  }
  return rows;
}

function localRow(local: LocalMapRow, key: string, activeId: string, noPlace: string, latest?: SharedMapHead): MapManagerRow {
  return {
    key, place: local.place || noPlace, name: local.name,
    source: local.origin ? "shared" : local.bundled ? "builtin" : "local",
    revision: local.revision, localId: local.id,
    head: latest?.revision === local.revision ? latest : local.origin,
    active: activeId === local.id, dirty: local.dirty,
  };
}

export function groupMapManagerRows(rows: readonly MapManagerRow[], query: string): [string, MapManagerRow[]][] {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const groups = new Map<string, MapManagerRow[]>();
  for (const row of rows) {
    const text = normalizeSearch(`${row.place} ${row.name} ${row.key} ${row.head?.saved_by ?? ""}`);
    if (!words.every(word => text.includes(word))) continue;
    const group = groups.get(row.place) ?? [];
    group.push(row);
    groups.set(row.place, group);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([place, group]) =>
    [place, group.sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key))]);
}
