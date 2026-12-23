// The scene's camera and prop moves as they run: the player (StoryScene) puts them in, the view samples them every
// frame. No pose on either end of a camera move means the game's own camera. Pure code.
import { airFaceKey } from "../airRooms";
import type { GlassFinish } from "../glassFinish";
import { changeWindowFinish, WINDOW_AIR_ACTION, type AirAction } from "../windowGlass";
import type { Direction, Vec2 } from "../types";
import { getStoryGameBridge } from "./storyGameBridge";
import type { CameraPose, ObjectMove, SceneCursor, SceneGlow } from "./storyScene";

interface Tween<T> { from: T; to: T; start: number; ms: number }
export interface Blend<T> { from: T; to: T; k: number }

const HOME: ObjectMove = { forward: 0, side: 0, h: 0, tilt: 0, turn: 0 };
interface Stage {
  camera?: Tween<CameraPose | undefined>;
  glow?: Tween<SceneGlow | undefined>;
  blur?: Tween<number>;
  sun?: Tween<number>;
  objects: Map<string, Tween<ObjectMove>>;
  hidden: Set<string>;
  glass?: ReadonlyMap<string, readonly AirAction[]>;
}

const gameStage: Stage = { objects: new Map(), hidden: new Set() };
const propListeners = new Set<() => void>();
let preview: { stage: Stage; time: number } | undefined;

// while the map is edited every prop is seen, those the story has put away too
let editing = false;
const NONE: ReadonlySet<string> = new Set();
export function setStageEditing(on: boolean) {
  if (editing === on) return;
  editing = on;
  for (const listener of propListeners) listener();
}

export const stageEditing = () => editing;

export const isScenePreviewStaged = () => preview !== undefined;

export function createScenePreviewStage() {
  const stage: Stage = { objects: new Map(), hidden: new Set(gameStage.hidden) };
  const session = { stage, time: 0 };
  return {
    move: (move: SceneCursor["moves"][number], atMs: number) => stageMoves([move], atMs, stage),
    show(time: number) {
      session.time = time;
      preview = session;
    },
    clear() {
      if (preview === session) preview = undefined;
      clearStage(stage);
      stage.sun = undefined;
      stage.hidden = new Set(gameStage.hidden);
    },
  };
}

const visibleStage = () => preview?.stage ?? gameStage;
const stageTime = (now: number) => preview?.time ?? now;

const sample = <T>(t: Tween<T>, now: number): Blend<T> => {
  const p = t.ms > 0 ? Math.min(1, Math.max(0, (now - t.start) / t.ms)) : 1;
  return { from: t.from, to: t.to, k: p * p * (3 - 2 * p) };
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const between = <T extends object>({ from, to, k }: Blend<T>): T =>
  Object.fromEntries(Object.entries(to).map(([key, v]) => [key, mix((from as Record<string, number>)[key] ?? v, v as number, k)])) as T;
// (where a running move is now, to start the next one from there)
const poseNow = (camera: Stage["camera"], now: number): CameraPose | undefined => {
  if (!camera) return undefined;
  const b = sample(camera, now);
  if (b.from && b.to) return between(b as Blend<CameraPose>);
  return b.k < 0.5 ? b.from : b.to;
};

export function stageMoves(moves: SceneCursor["moves"], now: number, stage = gameStage) {
  for (const move of moves) {
    if (move.k === "glass") {
      if (stage === gameStage) getStoryGameBridge()?.glass(move.action, move.cell, move.side);
      else {
        const key = airFaceKey(move.cell, move.side);
        const actions = stage.glass?.get(key) ?? [];
        stage.glass = new Map(stage.glass).set(key, [...actions, WINDOW_AIR_ACTION[move.action]]);
      }
    } else if (move.k === "hide") { if (move.on) stage.hidden.add(move.target); else stage.hidden.delete(move.target); }
    else if (move.k === "camera") stage.camera = { from: poseNow(stage.camera, now), to: move.pose, start: now, ms: move.ms };
    else if (move.k === "glow") {
      // (a running change is cut short: the next one starts from its nearer end)
      const b = stage.glow && sample(stage.glow, now);
      stage.glow = { from: b && (b.k < 0.5 ? b.from : b.to), to: move.glow, start: now, ms: move.ms };
    } else if (move.k === "blur") stage.blur = { from: numberAt(stage.blur, now), to: move.amount, start: now, ms: move.ms };
    else if (move.k === "sun") stage.sun = { from: numberAt(stage.sun, now), to: move.amount, start: now, ms: move.ms };
    else {
      const running = stage.objects.get(move.target);
      stage.objects.set(move.target, { from: running ? between(sample(running, now)) : HOME, to: move.move, start: now, ms: move.ms });
    }
  }
  if (stage === gameStage && moves.some(({ k }) => k === "hide" || k === "object" || k === "camera")) {
    for (const listener of propListeners) listener();
  }
}

export function subscribeStageProps(listener: () => void) {
  propListeners.add(listener);
  return () => { propListeners.delete(listener); };
}

// For baked effects, sample the game stage at story events and when a prop finishes moving.
export function bakedStageProps(now: number) {
  const { camera, objects } = gameStage;
  const hidden = editing ? NONE : gameStage.hidden;
  let nextEnd = Infinity;
  const poses = [...objects].map(([target, tween]) => {
    const end = tween.start + tween.ms;
    if (end > now) nextEnd = Math.min(nextEnd, end);
    return [target, between(sample(tween, now))] as const;
  });
  return { staged: !!camera || editing, hidden, poses, nextEnd };
}

export function stageCamera(now: number): Blend<CameraPose | undefined> | undefined {
  const { camera } = visibleStage();
  return camera && sample(camera, stageTime(now));
}
export const stageObjects = (now: number): [string, ObjectMove][] =>
  [...visibleStage().objects].map(([target, tween]) => [target, between(sample(tween, stageTime(now)))]);
export const stageHidden = (): ReadonlySet<string> => editing && !preview ? NONE : visibleStage().hidden;
export function stageGlow(now: number): Blend<SceneGlow | undefined> | undefined {
  const { glow } = visibleStage();
  return glow && sample(glow, stageTime(now));
}
function numberAt(tween: Tween<number> | undefined, now: number): number {
  if (!tween) return 0;
  const b = sample(tween, now);
  return mix(b.from, b.to, b.k);
}
export const stageBlur = (now: number): number => numberAt(visibleStage().blur, stageTime(now));

export const stageSun = (now: number): number => numberAt(visibleStage().sun, stageTime(now));
export const resetStageSun = () => { gameStage.sun = undefined; };

export const previewGlass = () => preview?.stage.glass;

export function stagedGlassFinish(glass: ReturnType<typeof previewGlass>, cell: Vec2, side: Direction, original: GlassFinish, current: GlassFinish) {
  return glass?.get(airFaceKey(cell, side))?.reduce((finish, action) => changeWindowFinish(action, finish, original), current) ?? current;
}

export function clearStage(stage = gameStage) {
  const propsChanged = stage.camera || stage.objects.size;
  stage.glow = undefined;
  stage.blur = undefined;
  stage.camera = undefined;
  stage.objects.clear();
  stage.glass = undefined;
  if (stage === gameStage && propsChanged) for (const listener of propListeners) listener();
}
