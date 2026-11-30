export const RENDER_EXPERIMENTS = [
  "crateInstances", "grassInstances", "earlyGrassLod", "snowDistanceLod",
  "smokeDistanceLod", "fireSmokeDistanceLod",
] as const;
export type RenderExperiment = typeof RENDER_EXPERIMENTS[number];

const overrides = new Map<RenderExperiment, boolean>();
const listeners = new Set<() => void>();
let version = 0;
let showFps = false;

export function experimentMode(key: RenderExperiment) {
  const override = overrides.get(key);
  if (override !== undefined) return override ? "1" : null;
  return import.meta.env.DEV && typeof location !== "undefined"
    ? new URLSearchParams(location.search).get(key) : null;
}

export function subscribeRenderExperiments(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const renderExperimentVersion = () => version;
export const fpsCounterEnabled = () => showFps;

export function setRenderExperiment(key: RenderExperiment, enabled: boolean) {
  overrides.set(key, enabled);
  version++;
  for (const listener of listeners) listener();
}

export function setFpsCounter(enabled: boolean) {
  showFps = enabled;
  for (const listener of listeners) listener();
}
