import type { Vec2 } from "../game/types";
import type { Rect } from "./mapEdits";

export type CellSet = ReadonlySet<string>;

const DIRECTIONS: readonly Vec2[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function cellKey({ x, y }: Vec2): string {
  return `${x},${y}`;
}

function parseCell(key: string): Vec2 {
  const comma = key.indexOf(",");
  return { x: Number(key.slice(0, comma)), y: Number(key.slice(comma + 1)) };
}

function readingOrder(a: Vec2, b: Vec2): number {
  return a.y - b.y || a.x - b.x;
}

export function emptyCells(): CellSet {
  return new Set();
}

export function hasCell(set: CellSet, cell: Vec2): boolean {
  return set.has(cellKey(cell));
}

export function toggleCell(set: CellSet, cell: Vec2): CellSet {
  const next = new Set(set);
  const key = cellKey(cell);
  if (!next.delete(key)) next.add(key);
  return next;
}

function editRect(set: CellSet, rect: Rect, add: boolean): CellSet {
  const next = new Set(set);
  const x0 = Math.min(rect.x0, rect.x1);
  const x1 = Math.max(rect.x0, rect.x1);
  const y0 = Math.min(rect.y0, rect.y1);
  const y1 = Math.max(rect.y0, rect.y1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const key = cellKey({ x, y });
      if (add) next.add(key);
      else next.delete(key);
    }
  }
  return next;
}

export function addRect(set: CellSet, rect: Rect): CellSet {
  return editRect(set, rect, true);
}

export function removeRect(set: CellSet, rect: Rect): CellSet {
  return editRect(set, rect, false);
}

export function listCells(set: CellSet): Vec2[] {
  return Array.from(set, parseCell).sort(readingOrder);
}

export function boundsOf(set: CellSet): Rect | null {
  let bounds: Rect | null = null;
  for (const key of set) {
    const { x, y } = parseCell(key);
    if (bounds === null) {
      bounds = { x0: x, y0: y, x1: x, y1: y };
    } else {
      bounds.x0 = Math.min(bounds.x0, x);
      bounds.y0 = Math.min(bounds.y0, y);
      bounds.x1 = Math.max(bounds.x1, x);
      bounds.y1 = Math.max(bounds.y1, y);
    }
  }
  return bounds;
}

export function islandsOf(set: CellSet): Vec2[][] {
  const remaining = new Set(set);
  const islands: Vec2[][] = [];
  for (const first of listCells(set)) {
    if (!remaining.delete(cellKey(first))) continue;
    const island = [first];
    for (let i = 0; i < island.length; i++) {
      const { x, y } = island[i];
      for (const direction of DIRECTIONS) {
        const neighbor = { x: x + direction.x, y: y + direction.y };
        if (remaining.delete(cellKey(neighbor))) island.push(neighbor);
      }
    }
    islands.push(island.sort(readingOrder));
  }
  return islands;
}

export function clipCells(set: CellSet, width: number, height: number): CellSet {
  const clipped = new Set<string>();
  for (const key of set) {
    const { x, y } = parseCell(key);
    if (x >= 0 && x < width && y >= 0 && y < height) clipped.add(key);
  }
  return clipped;
}
