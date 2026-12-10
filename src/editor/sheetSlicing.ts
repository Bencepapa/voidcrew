// Cutting a sprite sheet whose rows and columns are not even: draggable cut
// lines, and each frame's source rect movable on its own. The frames are then
// packed into an even grid, which is all the game and the saved sheet know of.

export interface SheetSlicing {
  // the cut positions across and down, in source pixels (cols+1 and rows+1 of them)
  xs: number[];
  ys: number[];
  // each frame's source rect moved by [dx, dy], row by row
  shifts: [number, number][];
}

export interface Pixels { data: Uint8ClampedArray; width: number; height: number }

const evenCuts = (size: number, parts: number) => Array.from({ length: parts + 1 }, (_, i) => Math.round(i * size / parts));

export const evenSlicing = (width: number, height: number, cols: number, rows: number): SheetSlicing => ({
  xs: evenCuts(width, cols), ys: evenCuts(height, rows),
  shifts: Array.from({ length: cols * rows }, () => [0, 0]),
});

export const slicingFits = (s: SheetSlicing, cols: number, rows: number) => s.xs.length === cols + 1 && s.ys.length === rows + 1;

// a cut moved to `to`, kept inside the sheet and a pixel from its neighbours
export function moveCut(cuts: number[], index: number, to: number, size: number): number[] {
  const low = index > 0 ? cuts[index - 1] + 1 : 0;
  const high = index < cuts.length - 1 ? cuts[index + 1] - 1 : size;
  return cuts.map((cut, i) => i === index ? Math.max(low, Math.min(high, Math.round(to))) : cut);
}

export function frameRect(s: SheetSlicing, col: number, row: number) {
  const [dx, dy] = s.shifts[row * (s.xs.length - 1) + col] ?? [0, 0];
  return { x: s.xs[col] + dx, y: s.ys[row] + dy, w: s.xs[col + 1] - s.xs[col], h: s.ys[row + 1] - s.ys[row] };
}

// the packed sheet's cell: the widest column by the tallest row
export function slicedCell(s: SheetSlicing): [number, number] {
  const widest = (cuts: number[]) => Math.max(...cuts.slice(1).map((cut, i) => cut - cuts[i]));
  return [widest(s.xs), widest(s.ys)];
}

// Packs the frames into an even grid: each centred in its cell, standing on the
// cell's bottom (where the feet belong). What lies outside a frame is `fill`.
export function repackSheet(src: Pixels, s: SheetSlicing, fill: readonly [number, number, number, number] = [0, 0, 0, 0]): Pixels {
  const cols = s.xs.length - 1, rows = s.ys.length - 1;
  const [cw, ch] = slicedCell(s);
  const width = cw * cols, height = ch * rows;
  const data = new Uint8ClampedArray(width * height * 4);
  if (fill.some(Boolean)) for (let i = 0; i < data.length; i += 4) data.set(fill, i);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const from = frameRect(s, col, row);
      const left = col * cw + Math.floor((cw - from.w) / 2), top = row * ch + ch - from.h;
      // only the part of the rect that is on the sheet
      const x0 = Math.max(0, -from.x), x1 = Math.min(from.w, src.width - from.x);
      for (let y = Math.max(0, -from.y); y < Math.min(from.h, src.height - from.y); y++) {
        if (x1 <= x0) break;
        const start = ((from.y + y) * src.width + from.x + x0) * 4;
        data.set(src.data.subarray(start, start + (x1 - x0) * 4), ((top + y) * width + left + x0) * 4);
      }
    }
  }
  return { data, width, height };
}

// How much to cut off every cell of a packed sheet to bring it within `limit`
// pixels a side: only empty margin, the same from each cell (nothing shifts
// between frames: the top, and both sides alike). null: there is not enough.
export function trimToFit(packed: Pixels, cols: number, rows: number, limit: number): { top: number; side: number } | null {
  const cw = packed.width / cols, ch = packed.height / rows;
  const top = Math.max(0, ch - Math.floor(limit / rows));
  const side = Math.max(0, Math.ceil((cw - Math.floor(limit / cols)) / 2));
  if (!top && !side) return { top, side };
  for (let y = 0; y < packed.height; y++) {
    for (let x = 0; x < packed.width; x++) {
      if (!packed.data[(y * packed.width + x) * 4 + 3]) continue;
      if (y % ch < top || x % cw < side || x % cw >= cw - side) return null;
    }
  }
  return { top, side };
}

export function cropCells(image: Pixels, cols: number, rows: number, top: number, side: number): Pixels {
  const cw = image.width / cols, ch = image.height / rows;
  const w = cw - 2 * side, h = ch - top;
  const data = new Uint8ClampedArray(w * cols * h * rows * 4);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      for (let y = 0; y < h; y++) {
        const from = ((row * ch + top + y) * image.width + col * cw + side) * 4;
        data.set(image.data.subarray(from, from + w * 4), ((row * h + y) * w * cols + col * w) * 4);
      }
    }
  }
  return { data, width: w * cols, height: h * rows };
}
