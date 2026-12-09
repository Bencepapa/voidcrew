// Developer render trials, switched on by a URL parameter in dev builds only (kept until they are measured).
export type RenderExperiment =
  "crateInstances" | "grassInstances" | "earlyGrassLod" | "snowDistanceLod" | "smokeDistanceLod" | "fireSmokeDistanceLod";

export function experimentMode(key: RenderExperiment) {
  return import.meta.env.DEV && typeof location !== "undefined"
    ? new URLSearchParams(location.search).get(key) : null;
}
