// The automap: which cells of a map the party has seen (concept/fantasy-ui-implementation-plan.md F6).
// One bit a cell, row by row; saved per map as "WxH:base64" (see automapStore.ts). The minimap shows
// only the seen cells, and faintly the unseen open cells right beside seen open ones (where the level
// goes on without a wall).

export interface Explored {
  w: number;
  h: number;
  bits: Uint8Array;
}

// how far the party maps around itself (cells)
export const AUTOMAP_RADIUS = 7;

export const emptyExplored = (w: number, h: number): Explored => ({ w, h, bits: new Uint8Array(Math.ceil((w * h) / 8)) });

export function isExplored(e: Explored, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= e.w || y >= e.h) return false;
  const i = y * e.w + x;
  return (e.bits[i >> 3] & (1 << (i & 7))) !== 0;
}

// the cells ("x,y") added: a new Explored when any was new, else null (nothing to save or draw again)
export function revealCells(e: Explored, cells: Iterable<string>): Explored | null {
  let bits: Uint8Array | null = null;
  for (const key of cells) {
    const comma = key.indexOf(",");
    const x = Number(key.slice(0, comma));
    const y = Number(key.slice(comma + 1));
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= e.w || y >= e.h) continue;
    const i = y * e.w + x;
    const mask = 1 << (i & 7);
    if (((bits ?? e.bits)[i >> 3] & mask) !== 0) continue;
    bits ??= e.bits.slice();
    bits[i >> 3] |= mask;
  }
  return bits ? { w: e.w, h: e.h, bits } : null;
}

// the unseen open cells next to (one of four sides) a seen open cell
export function frontierCells(e: Explored, isWall: (x: number, y: number) => boolean): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < e.h; y++) {
    for (let x = 0; x < e.w; x++) {
      if (isExplored(e, x, y) || isWall(x, y)) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isExplored(e, x + dx, y + dy) && !isWall(x + dx, y + dy));
      if (near) out.push({ x, y });
    }
  }
  return out;
}

// the seen cells as runs along each row: [y, x0, x1] (one SVG rect a run)
export function exploredRuns(e: Explored): [number, number, number][] {
  const runs: [number, number, number][] = [];
  for (let y = 0; y < e.h; y++) {
    let start = -1;
    for (let x = 0; x <= e.w; x++) {
      const seen = x < e.w && isExplored(e, x, y);
      if (seen && start < 0) start = x;
      else if (!seen && start >= 0) {
        runs.push([y, start, x - 1]);
        start = -1;
      }
    }
  }
  return runs;
}

export function encodeExplored(e: Explored): string {
  let binary = "";
  for (const b of e.bits) binary += String.fromCharCode(b);
  return `${e.w}x${e.h}:${btoa(binary)}`;
}

// a saved one for a map this size, else null (none, another size - the map was edited - or unreadable)
export function decodeExplored(saved: unknown, w: number, h: number): Explored | null {
  if (typeof saved !== "string") return null;
  const m = /^(\d+)x(\d+):(.*)$/.exec(saved);
  if (!m || Number(m[1]) !== w || Number(m[2]) !== h) return null;
  try {
    const binary = atob(m[3]);
    const e = emptyExplored(w, h);
    if (binary.length !== e.bits.length) return null;
    for (let i = 0; i < binary.length; i++) e.bits[i] = binary.charCodeAt(i);
    return e;
  } catch {
    return null;
  }
}
