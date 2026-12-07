import { createFrameProfiler } from "./frameProfilerHistory";
import type { Object3D } from "three";

const profiler = typeof window !== "undefined" && (
  import.meta.env.DEV || new URLSearchParams(window.location.search).get("framePerf") === "1"
) ? createFrameProfiler(() => performance.now()) : undefined;

const noop = () => {};
export const profBegin = profiler?.begin ?? noop;
export const profEnd = profiler?.end ?? noop;
export const profFrameStart = profiler?.frameStart ?? noop;
export const profFrameEnd = profiler?.frameEnd ?? noop;

let sceneObjects: number | undefined;
let sampledAt = -Infinity;
export const profSampleSceneObjects = profiler ? (scene: Object3D) => {
  const now = performance.now();
  if (now - sampledAt < 1000) return;
  sampledAt = now;
  let count = 0;
  scene.traverse(() => { count++; });
  sceneObjects = count;
} : noop;

type FrameProfilerConsole = Pick<ReturnType<typeof createFrameProfiler>, "reset" | "spikes"> & {
  summary: () => ReturnType<ReturnType<typeof createFrameProfiler>["summary"]> & { sceneObjects?: number };
};
declare global {
  interface Window {
    __voidcrewFrameProf?: FrameProfilerConsole;
  }
}

if (profiler) {
  const { reset, summary, spikes } = profiler;
  window.__voidcrewFrameProf = {
    reset() {
      sampledAt = -Infinity;
      sceneObjects = undefined;
      reset();
    },
    summary: () => ({ ...summary(), sceneObjects }),
    spikes,
  };
}
