// How fine the light grid is (see lightGrid.ts).

// (up: finer than this hardly shows)
const MAX_PER_HEIGHT = 16;
// samples per wall height up, for a density across
export const samplesPerHeight = (perCell: number) => Math.min(MAX_PER_HEIGHT, Math.max(4, perCell));

export const MAX_GRID_PER_CELL = 32;
// A fine grid grows fast (a sample is 24 bytes on the GPU, several times that while baking), so past
// FREE_PER_CELL the density gives way until the grid fits these.
const FREE_PER_CELL = 12;
const MAX_SAMPLES = 8_000_000;
const MAX_ACROSS = 2048;

// the samples per cell a map's grid can really have, `height` wall heights from its lowest floor to its highest ceiling
export function gridPerCell(wanted: number, width: number, depth: number, height: number): number {
  let n = Math.min(MAX_GRID_PER_CELL, Math.max(1, Math.round(wanted)));
  const samples = (p: number) => width * p * depth * p * (Math.round(height * samplesPerHeight(p)) + 1);
  while (n > FREE_PER_CELL && (samples(n) > MAX_SAMPLES || Math.max(width, depth) * n > MAX_ACROSS)) n--;
  return n;
}
