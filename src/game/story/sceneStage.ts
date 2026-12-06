// The scene's camera and prop moves as they run: the player (StoryScene) puts them in, the view samples them every
// frame. No pose on either end of a camera move means the game's own camera. Pure code.
import type { CameraPose, ObjectMove, SceneCursor, SceneGlow } from "./storyScene";

interface Tween<T> { from: T; to: T; start: number; ms: number }
export interface Blend<T> { from: T; to: T; k: number }

const HOME: ObjectMove = { forward: 0, side: 0, h: 0, tilt: 0, turn: 0 };
let camera: Tween<CameraPose | undefined> | undefined;
const objects = new Map<string, Tween<ObjectMove>>();
let glow: Tween<SceneGlow | undefined> | undefined;
let blur: Tween<number> | undefined;
// props kept out of sight (`@hide`): unlike the moves they outlast the scene, until `@show` (or a reload)
const hidden = new Set<string>();

const sample = <T>(t: Tween<T>, now: number): Blend<T> => {
  const p = t.ms > 0 ? Math.min(1, Math.max(0, (now - t.start) / t.ms)) : 1;
  return { from: t.from, to: t.to, k: p * p * (3 - 2 * p) };
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const between = <T extends object>({ from, to, k }: Blend<T>): T =>
  Object.fromEntries(Object.entries(to).map(([key, v]) => [key, mix((from as Record<string, number>)[key] ?? v, v as number, k)])) as T;
// (where a running move is now, to start the next one from there)
const poseNow = (now: number): CameraPose | undefined => {
  if (!camera) return undefined;
  const b = sample(camera, now);
  if (b.from && b.to) return between(b as Blend<CameraPose>);
  return b.k < 0.5 ? b.from : b.to;
};

export function stageMoves(moves: SceneCursor["moves"], now: number) {
  for (const move of moves) {
    if (move.k === "hide") { if (move.on) hidden.add(move.target); else hidden.delete(move.target); }
    else if (move.k === "camera") camera = { from: poseNow(now), to: move.pose, start: now, ms: move.ms };
    else if (move.k === "glow") {
      // (a running change is cut short: the next one starts from its nearer end)
      const b = glow && sample(glow, now);
      glow = { from: b && (b.k < 0.5 ? b.from : b.to), to: move.glow, start: now, ms: move.ms };
    } else if (move.k === "blur") blur = { from: stageBlur(now), to: move.amount, start: now, ms: move.ms };
    else {
      const running = objects.get(move.target);
      objects.set(move.target, { from: running ? between(sample(running, now)) : HOME, to: move.move, start: now, ms: move.ms });
    }
  }
}
export const stageCamera = (now: number): Blend<CameraPose | undefined> | undefined => camera && sample(camera, now);
export const stageObjects = (now: number): [string, ObjectMove][] => [...objects].map(([target, t]) => [target, between(sample(t, now))]);
export const stageHidden = (): ReadonlySet<string> => hidden;
export const stageGlow = (now: number): Blend<SceneGlow | undefined> | undefined => glow && sample(glow, now);
export function stageBlur(now: number): number {
  if (!blur) return 0;
  const b = sample(blur, now);
  return mix(b.from, b.to, b.k);
}
export function clearStage() {
  glow = undefined;
  blur = undefined;
  camera = undefined;
  objects.clear();
}
