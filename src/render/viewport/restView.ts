// The view while the party rests (Void Fantasy's Rest button): the eye sinks as they sit down, the screen fades
// to black for a few seconds, then fades back in as they stand up again. performance.now() times.
const SIT_MS = 900;
const FADE_MS = 600;
const BLACK_MS = 3000;
const STAND_MS = 900;
// the whole rest
export const REST_MS = SIT_MS - 200 + FADE_MS + BLACK_MS + STAND_MS;
const SINK = 0.5; // how much of the eye's height it gives up

let startedAt: number | null = null;
export const startRestView = (now: number) => { startedAt = now; };
export const endRestView = () => { startedAt = null; };

const ease = (x: number) => x * x * (3 - 2 * x);
const clamp = (x: number) => Math.max(0, Math.min(1, x));

// sink: 0..1 how far down the eye is; black: 0..1 the screen's cover
export function restView(now: number): { sink: number; black: number } {
  if (startedAt === null) return { sink: 0, black: 0 };
  const t = now - startedAt;
  const fadeOutAt = SIT_MS - 200, fadeInAt = fadeOutAt + FADE_MS + BLACK_MS;
  if (t >= fadeInAt + STAND_MS) return { sink: 0, black: 0 };
  const sinkIn = ease(clamp(t / SIT_MS));
  const standUp = ease(clamp((t - fadeInAt) / STAND_MS));
  const black = ease(clamp((t - fadeOutAt) / FADE_MS)) * (1 - ease(clamp((t - fadeInAt) / FADE_MS)));
  return { sink: sinkIn * (1 - standUp) * SINK, black };
}