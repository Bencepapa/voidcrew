// Sunlight and skylight through the holes of textures set to show the sky (TextureTuning.skyBehind): the bake's rays
// pass a wall panel or a ceiling tile where its texture is transparent. Plain data, so it can go to the bake worker.

// a texture's alpha, coarse: SKY_MASK x SKY_MASK, from the top left; 1 is solid
export const SKY_MASK = 32;

export interface SkyHoles {
  masks: Uint8Array[];
  // [cell * 4 + side, bottom, top, image row at the top, at the bottom (0..1), mask]
  faces: [face: number, bottom: number, top: number, rowTop: number, rowBottom: number, mask: number][];
  // [cell, mask]
  ceilings: [cell: number, mask: number][];
}

const clear = (mask: Uint8Array, u: number, row: number) => {
  const at = (t: number) => Math.min(SKY_MASK - 1, Math.max(0, Math.floor(t * SKY_MASK)));
  return !mask[at(row) * SKY_MASK + at(u)];
};

// Whether a ray gets through, given where it meets a face (x, y, z: cells and wall heights) or a ceiling.
export function createHoleTest(holes: SkyHoles | undefined, width: number) {
  const faces = new Map<number, SkyHoles["faces"]>();
  for (const f of holes?.faces ?? []) faces.set(f[0], [...(faces.get(f[0]) ?? []), f]);
  const ceilings = new Map(holes?.ceilings ?? []);
  return {
    face(key: number, x: number, y: number, z: number): boolean {
      const panel = faces.get(key)?.find((f) => y >= f[1] && y <= f[2]);
      if (!panel) return false;
      const [, bottom, top, rowTop, rowBottom, mask] = panel;
      const cell = Math.floor(key / 4);
      const dx = x - (cell % width), dz = z - Math.floor(cell / width);
      // across the face as it's seen from its cell, left to right (sides: E, W, S, N)
      const u = 0.5 + [dz, -dz, -dx, dx][key % 4];
      return clear(holes!.masks[mask], u, rowTop + ((top - y) / (top - bottom)) * (rowBottom - rowTop));
    },
    ceiling(cell: number, x: number, z: number): boolean {
      const mask = ceilings.get(cell);
      // (a ceiling tile's picture has its top toward +z)
      return mask !== undefined && clear(holes!.masks[mask], x - (cell % width) + 0.5, 0.5 - (z - Math.floor(cell / width)));
    },
  };
}
