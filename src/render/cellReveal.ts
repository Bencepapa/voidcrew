// What a game that keeps its own fog of war tells the viewport about each map cell: how much of the light falling
// there is shown. 0: never seen (not drawn), 255: in sight, between: seen before, remembered in a dimmer light.
// Row by row; a new object whenever anything changes. Unset (every other game): the viewport's own sight.
export interface CellReveal {
  readonly width: number;
  readonly height: number;
  readonly levels: Uint8Array;
}

export const IN_SIGHT = 255;
// how long a cell takes to brighten or dim (seconds, time constant)
const FADE_TAU = 0.12;

// the cells to draw, and those whose lights and movement are live
export function revealSets(reveal: CellReveal): { known: Set<string>; lit: Set<string> } {
  const known = new Set<string>();
  const lit = new Set<string>();
  reveal.levels.forEach((level, i) => {
    if (!level) return;
    const key = `${i % reveal.width},${Math.floor(i / reveal.width)}`;
    known.add(key);
    if (level === IN_SIGHT) lit.add(key);
  });
  return { known, lit };
}

// Moves the shown levels toward the wanted ones (all in sight without a reveal) and writes them into every
// `stride`-th byte from `offset`. Returns whether a byte changed. `dt` Infinity: at once.
export function easeReveal(shown: Float32Array, reveal: CellReveal | undefined, dt: number, bytes: Uint8Array, stride: number, offset: number): boolean {
  const k = 1 - Math.exp(-dt / FADE_TAU);
  let changed = false;
  for (let i = 0; i < shown.length; i++) {
    const goal = reveal ? reveal.levels[i] ?? 0 : IN_SIGHT;
    const gap = goal - shown[i];
    if (gap) shown[i] = Math.abs(gap) < 1 ? goal : shown[i] + gap * k;
    const byte = Math.round(shown[i]);
    if (bytes[i * stride + offset] === byte) continue;
    bytes[i * stride + offset] = byte;
    changed = true;
  }
  return changed;
}
