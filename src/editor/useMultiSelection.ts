import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MapFile } from "../game/mapFormat";
import type { GameMap, Vec2 } from "../game/types";
import { isTextEntry } from "../keyboardFocus";
import { isSearchControl } from "../search/searchKeyboard";
import { addRect, boundsOf, clipCells, emptyCells, listCells, toggleCell, type CellSet } from "./cellSet";
import { addEntities, deleteEntities, ENTITY_KINDS, entitiesInCells, hasEntity, listEntities, removeEntities, selectionOf, type EntityRef, type EntitySelection } from "./entitySelection";
import { rectCells, removeActor, removeItem, removeSmoke, removeSound, type Rect } from "./mapEdits";

export type SelectionMode = "entities" | "area";
export type SelectionGesture = "replace" | "add" | "toggle";

export function selectionLayer(kind: string): string {
  return kind === "actor" || kind === "npc" ? "robot" : kind;
}

interface Options {
  active: boolean;
  map: GameMap;
  hiddenLayers: ReadonlySet<string>;
  lockedLayers: ReadonlySet<string>;
  getFile: () => MapFile | null;
  edit: (change: (file: MapFile) => MapFile) => void;
  onGroupSelected: () => void;
  isPasting: () => boolean;
}

interface Group {
  file: MapFile;
  selection: EntitySelection;
}

const linkedRemovers = { actor: removeActor, item: removeItem, smoke: removeSmoke, sound: removeSound };

function isLinkedKind(kind: EntityRef["kind"]): kind is keyof typeof linkedRemovers {
  return kind in linkedRemovers;
}

function deleteGroup(file: MapFile, selected: readonly EntityRef[]): MapFile {
  // Single-entity removers keep cell/index operable targets aligned as entries shift.
  for (const { kind, index } of [...selected].sort((a, b) => b.index - a.index)) {
    if (isLinkedKind(kind)) linkedRemovers[kind](file, index);
  }
  return deleteEntities(file, selected.filter(({ kind }) => !isLinkedKind(kind)));
}

export function useMultiSelection(options: Options) {
  const { active, map, hiddenLayers, lockedLayers, getFile } = options;
  const [mode, setMode] = useState<SelectionMode>("area");
  const [area, setArea] = useState<{ mapId: string; cells: CellSet } | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const file = group ? getFile() : null;
  const blocked = useMemo(() => new Set(ENTITY_KINDS.filter((kind) => {
    const layer = selectionLayer(kind);
    return hiddenLayers.has(layer) || lockedLayers.has(layer);
  })), [hiddenLayers, lockedLayers]);
  const areaCells = useMemo(() => active && mode === "area" && area?.mapId === map.id
    ? clipCells(area.cells, map.width, map.height)
    : null, [active, mode, area, map.id, map.width, map.height]);
  const cells = useMemo(() => areaCells ? listCells(areaCells) : [], [areaCells]);
  const rectangle = useMemo(() => {
    const bounds = areaCells && boundsOf(areaCells);
    return bounds && cells.length === (bounds.x1 - bounds.x0 + 1) * (bounds.y1 - bounds.y0 + 1) ? bounds : null;
  }, [areaCells, cells.length]);
  const selected = useMemo(() => active && mode === "entities" && group && group.file === file
    ? listEntities(group.selection).filter(({ kind }) => !blocked.has(kind))
    : [], [active, mode, group, file, blocked]);
  const entityCells = useMemo(() => {
    if (!file || !selected.length) return [];
    const lists = {
      prop: file.props, item: file.items, actor: file.actors, light: file.lights,
      smoke: file.smokes, sound: file.sounds, decal: file.decals,
    };
    const cells = new Map<string, Vec2>();
    for (const { kind, index } of selected) {
      const cell = lists[kind]?.[index];
      if (cell) cells.set(`${cell.x},${cell.y}`, { x: cell.x, y: cell.y });
    }
    return [...cells.values()];
  }, [file, selected]);

  const clearGroup = useCallback(() => setGroup(null), []);
  const clear = useCallback(() => {
    setArea(null);
    clearGroup();
  }, [clearGroup]);
  const changeMode = useCallback((next: SelectionMode) => {
    setMode(next);
    clear();
  }, [clear]);
  const focusCell = (cell: Vec2) => {
    changeMode("area");
    setArea({ mapId: map.id, cells: addRect(emptyCells(), { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y }) });
  };

  // File identity invalidates index references on edits, loading and undo.
  useEffect(() => {
    if (group && (!active || group.file !== file)) clearGroup();
  }, [active, group, file, clearGroup]);
  useEffect(() => {
    if (area && area.mapId !== map.id) setArea(null);
  }, [area, map.id]);

  // The minimap memoizes its drawing, so gesture and key callbacks read the current editor state.
  const live = useRef({ options, mode, areaCells, group, blocked, selected });
  live.current = { options, mode, areaCells, group, blocked, selected };
  const onSelect = useCallback((rect: Rect, gesture: SelectionGesture) => {
    const now = live.current;
    if (!now.options.active || now.options.isPasting()) return;
    if (now.mode === "area") {
      const base = gesture === "replace" ? emptyCells() : now.areaCells ?? emptyCells();
      const cells = gesture === "toggle" ? toggleCell(base, { x: rect.x0, y: rect.y0 }) : addRect(base, rect);
      setArea({ mapId: now.options.map.id, cells });
      return;
    }
    const file = now.options.getFile();
    if (!file) return;
    const hits = entitiesInCells(file, rectCells(rect), now.blocked);
    const current = selectionOf(now.group?.file === file ? now.selected : []);
    const next = gesture === "replace" ? selectionOf(hits)
      : gesture === "toggle" && hits.every((hit) => hasEntity(current, hit)) ? removeEntities(current, hits)
      : addEntities(current, hits);
    if (next.keys.size) now.options.onGroupSelected();
    setGroup(next.keys.size ? { file, selection: next } : null);
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (isTextEntry(event.target) || isSearchControl(event.target)) return;
      const { options, group, selected } = live.current;
      if (event.key === "Escape" && !options.isPasting()) clear();
      if (event.key !== "Delete" || event.ctrlKey || event.metaKey || event.altKey || options.isPasting()
        || !selected.length || !group || options.getFile() !== group.file) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) options.edit((file) => deleteGroup(file, selected));
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active, clear]);

  return { mode, changeMode, cells, rectangle, entityCells, selected, count: selected.length, onSelect, clear, clearGroup, focusCell };
}
