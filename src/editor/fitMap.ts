// Fitting a picture's map to the picture: pickups and decals store every map in the diffuse's size. Pure.

/** The same picture in another resolution (a one pixel rounding is allowed), not another shape. */
export function sameShape(a: { width: number; height: number }, b: { width: number; height: number }): boolean {
  return Math.abs(a.width * b.height - b.width * a.height) <= Math.max(a.width, b.width, a.height, b.height);
}

/** Pixels in another size: enlarged as they are (pixel art stays crisp), shrunk by averaging what each one covers. */
export function fitPixels(source: { data: Uint8ClampedArray; width: number; height: number }, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const span = (i: number, from: number, to: number) => {
    const start = Math.floor(i * from / to);
    return [start, Math.max(start + 1, Math.floor((i + 1) * from / to))] as const;
  };
  for (let y = 0; y < height; y++) {
    const [top, bottom] = span(y, source.height, height);
    for (let x = 0; x < width; x++) {
      const [left, right] = span(x, source.width, width);
      const sum = [0, 0, 0, 0];
      for (let sy = top; sy < bottom; sy++) for (let sx = left; sx < right; sx++) {
        for (let c = 0; c < 4; c++) sum[c] += source.data[(sy * source.width + sx) * 4 + c];
      }
      const count = (bottom - top) * (right - left);
      for (let c = 0; c < 4; c++) out[(y * width + x) * 4 + c] = Math.round(sum[c] / count);
    }
  }
  return out;
}
