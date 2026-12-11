// The cover mask of an actor sheet: where the figure's own pixels are drawn
// over what it holds or wears (a hand over a hilt, hair over a hat's edge). One
// image the size of the sheet, a colour channel a socket: red the right hand,
// green the left, blue the head.

export const MASK_CHANNEL: Record<string, 0 | 1 | 2> = { handR: 0, handL: 1, head: 2 };

export type BrushShape = "round" | "square";

export interface Rect { x: number; y: number; w: number; h: number }

// One dab on RGBA pixels, `size` pixels across, only inside `clip`; value 0 erases.
export function paintBrush(
  data: Uint8ClampedArray, width: number, clip: Rect,
  x: number, y: number, size: number, shape: BrushShape, channel: number, value: number,
) {
  const r = size / 2;
  const x0 = Math.max(clip.x, Math.floor(x - r)), x1 = Math.min(clip.x + clip.w, Math.ceil(x + r));
  const y0 = Math.max(clip.y, Math.floor(y - r)), y1 = Math.min(clip.y + clip.h, Math.ceil(y + r));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const dx = px + 0.5 - x, dy = py + 0.5 - y;
      if (shape === "round" ? dx * dx + dy * dy > r * r : Math.abs(dx) > r || Math.abs(dy) > r) continue;
      data[(py * width + px) * 4 + channel] = value;
    }
  }
}

// The figure's pixels where the mask has the channel: what is drawn again over the attachment.
export function coverPixels(figure: Uint8ClampedArray, mask: Uint8ClampedArray, channel: number) {
  const out = new Uint8ClampedArray(figure.length);
  for (let i = 0; i < figure.length; i += 4) {
    if (mask[i + channel] < 128 || figure[i + 3] < 128) continue;
    out.set(figure.subarray(i, i + 4), i);
  }
  return out;
}

export function maskEmpty(data: Uint8ClampedArray) {
  for (let i = 0; i < data.length; i += 4) if (data[i] || data[i + 1] || data[i + 2]) return false;
  return true;
}
