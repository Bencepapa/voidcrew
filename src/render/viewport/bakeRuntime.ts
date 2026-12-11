import type { LightSpec } from "../../game/lights";
import type { Scene } from "three";
import { DIR_VECTOR } from "../../game/movement";
import { isSharedPropId, PROP_TYPES } from "../../game/props";
import type { GameMap } from "../../game/types";
import { bakedStageProps, subscribeStageProps } from "../../game/story/sceneStage";
import type { LightBakeRequest, LightBakeResult } from "../lightBake.worker";
import { computeLightBake } from "../lightBakeJob";
import { setLightGrid, type LightGridUniforms } from "../lightGrid";
import { isTextureSetId } from "../textureSets";
import { bakeInputs, shouldBakeQuickFirst } from "./bakeInputs";
import { EDIT_SETTLE_MS, LIGHT_EDIT_SETTLE_MS } from "./constants";
import { markEditorPerformance, timeEditorBake } from "../../editor/editPerformance";
import { createProbeDebug } from "./probeDebug";
import { bakeCache } from "./sceneCache";
import type { ViewportSettings } from "./settings";
import type { SkyWall } from "./skyBakeInputs";
import { skyHolesOf } from "./skyHoleInputs";
import { occludersOf } from "../bakeOccluders";
import type { SunBeams } from "../sunBeams";
import { sunBeamsOf } from "../sunBeamSpecs";
import { stagedBeamOccluders } from "../stagedBeamOccluders";
import { wallVariantRoll } from "./walls";
import { profTask, profWork } from "./frameProfiler";

function skyWallOf(map: GameMap, settings: ViewportSettings): SkyWall {
  const deckWall = isTextureSetId(map.textures?.wall) ? map.textures.wall : undefined;
  const primary = deckWall ?? settings.textureSet;
  const accent = isTextureSetId(map.textures?.accent) ? map.textures.accent : deckWall ? "none" : settings.accentTextureSet;
  const hasAccent = accent !== "none" && accent !== "sky" && accent !== primary && settings.accentRatio > 0;
  return (x, z, direction) => {
    const offset = DIR_VECTOR[direction];
    const face = map.faceTextureAt?.(x, z, direction);
    if (isTextureSetId(face)) return face === "sky";
    const wall = map.wallTextureAt?.(x, z);
    if (isTextureSetId(wall)) return wall === "sky";
    return primary === "sky" &&
      (!hasAccent || wallVariantRoll(x + offset.x * 0.5, z + offset.y * 0.5) >= settings.accentRatio);
  };
}

interface BakeRuntimeContext {
  scene: Scene;
  map: GameMap;
  settingsRef: { readonly current: ViewportSettings };
  latestMapRef: { readonly current: GameMap };
  rebakeRef: { current: (() => void) | null };
  getLiveMap(): GameMap;
  getStageFacing(): readonly [number, number];
  getMapLights(): LightSpec[];
  lightGrid: LightGridUniforms;
  sunBeams: SunBeams;
  wallHeight: number;
  max3DTextureSize: number;
  isDisposed(): boolean;
  tick(name: string, since: number, end?: number): void;
  track(work: Promise<void>): Promise<void>;
}

export function createBakeRuntime({
  scene, map, settingsRef, latestMapRef, rebakeRef, getLiveMap, getStageFacing, getMapLights, lightGrid, sunBeams, wallHeight, max3DTextureSize, isDisposed, tick, track,
}: BakeRuntimeContext) {
  const probeDebug = createProbeDebug(scene);
  let currentGrid: LightBakeResult["data"] | undefined;
  const updateProbeDebug = () => probeDebug.update(settingsRef.current.showLightProbes ? currentGrid : undefined);

  // the bake (and a coarser one for the ambient part, if the map asks)
  let cancelBake: (() => void) | undefined;
  const previewingStructure = () => getLiveMap().structureKey !== map.structureKey;
  const inputsFor = (m: GameMap, quick: boolean) =>
    bakeInputs(m, quick, previewingStructure(), settingsRef.current, getMapLights(), wallHeight, PROP_TYPES, isSharedPropId, skyWallOf(m, settingsRef.current),
      // (a texture read late: bake again with it)
      skyHolesOf(m, settingsRef.current, () => { if (!isDisposed()) rebakeRef.current?.(); }));
  let updateSunBeams: (() => void) | undefined;
  let stageTimer: ReturnType<typeof setTimeout> | undefined;
  const offStage = subscribeStageProps(() => {
    if (!updateSunBeams) return;
    clearTimeout(stageTimer);
    stageTimer = setTimeout(() => updateSunBeams?.(), 0);
  });
  const bake = (m: GameMap, quick = false): Promise<void> => {
    cancelBake?.();
    const bakeFrom = performance.now();
    const { options, ambientDensity, reflectionDensity, lights, sharedPropTypes, skySurfaces, skyOpenings, skyHoles, cacheKey } = inputsFor(m, quick);
    const finishTiming = timeEditorBake(quick ? "quick-bake" : "full-bake", options.perCell);
    const { width, height, cells, floorHeights, ceilingHeights, props, bridges } = m;
    const bakeMap = { width, height, cells, floorHeights, ceilingHeights, props, bridges, sharedPropTypes, skySurfaces, skyOpenings, skyHoles };
    // the sun's shafts: made anew only when the openings, the sun or the geometry changed
    const sun = skyHoles && options.sky;
    clearTimeout(stageTimer);
    if (sun) {
      const key = JSON.stringify([skyHoles, sun.color, sun.intensity, sun.azimuth, sun.elevation, cells, floorHeights, ceilingHeights,
        props, bridges, sharedPropTypes, skySurfaces, skyOpenings]);
      updateSunBeams = () => {
        const now = performance.now();
        const stage = bakedStageProps(now);
        const { key: stageKey, propBox } = stagedBeamOccluders(bakeMap, stage, getStageFacing(), wallHeight);
        sunBeams.set(key + JSON.stringify(stageKey), () => sunBeamsOf(bakeMap, occludersOf(bakeMap, true, propBox), wallHeight, sun),
          sun.color, sun.intensity / 3);
        clearTimeout(stageTimer);
        if (stage.nextEnd < Infinity) stageTimer = setTimeout(() => updateSunBeams?.(), Math.ceil(stage.nextEnd - now));
      };
      updateSunBeams();
    } else {
      updateSunBeams = undefined;
      sunBeams.set("", () => [], 0, 0);
    }
    const request: LightBakeRequest = { map: bakeMap, lights, wallHeight, options, ambientDensity, reflectionDensity };
    const applyBake = profWork("lightGrid", ({ data, ambient, reflection, timing }: LightBakeResult) => {
      bakeCache.set(cacheKey, { data, ambient, reflection });
      const applyFrom = performance.now();
      if (timing) {
        const start = performance.timeOrigin + bakeFrom;
        tick("light worker startup and request", start, timing.receivedAt);
        tick("light grid computation", timing.receivedAt, timing.computedAt);
        tick("light grid packing", timing.computedAt, timing.packedAt);
        tick("light worker response", timing.packedAt, performance.timeOrigin + applyFrom);
      }
      const supported = reflection && Math.max(reflection.nx, reflection.ny, reflection.nz) <= max3DTextureSize;
      setLightGrid(lightGrid, data, ambient, supported ? reflection : undefined);
      currentGrid = data;
      tick("light grid texture setup", applyFrom);
      tick("light bake", bakeFrom);
      finishTiming?.();
    });
    const fallback = profTask("lightBakeFallback", () => applyBake({ ...computeLightBake(request), timing: undefined }));
    // the same inputs as a bake before (a rebuild for a texture change, say): its result, at once
    const cached = bakeCache.get(cacheKey);
    if (cached) {
      applyBake(cached);
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      let worker: Worker;
      const recover = () => {
        try {
          fallback();
          resolve();
        } catch (error) {
          reject(error);
        }
      };
      try {
        worker = new Worker(new URL("../lightBake.worker.ts", import.meta.url), { type: "module" });
      } catch {
        recover();
        return;
      }
      const finish = () => {
        worker.terminate();
        cancelBake = undefined;
      };
      cancelBake = () => {
        finish();
        resolve();
      };
      worker.onmessage = ({ data }: MessageEvent<LightBakeResult>) => {
        finish();
        try {
          applyBake(data);
          resolve();
        } catch (error) {
          reject(error);
        }
      };
      worker.onerror = (event) => {
        event.preventDefault();
        finish();
        recover();
      };
      try {
        worker.postMessage(request);
      } catch {
        finish();
        recover();
      }
    }).catch((error) => console.error("Light bake failed:", error));
  };

  function start(settings: Pick<ViewportSettings, "lightGridQuickDensity">) {
    // The scene is ready after a rough bake (a few samples a cell, see lightGridQuickDensity) and the real one follows in
    // the background and replaces it: a big map no longer waits tens of seconds for its light. (Off, or no coarser than the
    // real density: the real bake only; a bake cached from before is used at once.)
    const quickFirst = shouldBakeQuickFirst(settings.lightGridQuickDensity, map, settingsRef.current);
    if (quickFirst && !bakeCache.get(inputsFor(map, false).cacheKey)) {
      // (only the rough one holds the scene back; the real one is not tracked)
      const rough = bake(map, true);
      track(rough);
      void rough.then(profTask("lightBakeFollowup", () => { if (!isDisposed()) void bake(map); }));
    } else {
      track(bake(map));
    }
  }

  // Light edits have a shorter idle window than geometry and prop edits.
  // Either bake uses the latest map, including edits queued on the other timer.
  let bakeTimer: ReturnType<typeof setTimeout> | undefined;
  let lightEditTimer: ReturnType<typeof setTimeout> | undefined;
  const hasPendingBake = () => bakeTimer !== undefined || lightEditTimer !== undefined || cancelBake !== undefined;
  const clearBakeTimers = () => {
    clearTimeout(bakeTimer);
    clearTimeout(lightEditTimer);
    bakeTimer = lightEditTimer = undefined;
  };
  // After an edit: a rough bake first (a few samples per cell, on the worker like the real one), so the change shows
  // within moments, then the real one replaces it. A newer edit cancels whichever is running.
  let bakeRun = 0;
  const bakeLatest = () => {
    clearBakeTimers();
    if (isDisposed()) return;
    const run = ++bakeRun;
    const m = latestMapRef.current;
    const quickDensity = settingsRef.current.lightGridQuickDensity;
    const rough = shouldBakeQuickFirst(quickDensity, m, settingsRef.current) && !previewingStructure();
    if (!rough) {
      void bake(m);
      return;
    }
    void bake(m, true).then(profTask("lightBakeFollowup", () => {
      if (!isDisposed() && run === bakeRun) void bake(latestMapRef.current);
    }));
  };
  const bakeSoon = () => {
    markEditorPerformance("bake-queued");
    clearTimeout(bakeTimer);
    bakeTimer = setTimeout(bakeAfterEditTask, EDIT_SETTLE_MS);
  };
  const bakeAfterLightEdit = () => {
    markEditorPerformance("bake-queued");
    // A dragged light or slider restarts its own idle window.
    clearBakeTimers();
    lightEditTimer = setTimeout(bakeAfterLightEditTask, LIGHT_EDIT_SETTLE_MS);
  };
  const bakeAfterEditTask = profTask("lightBakeAfterEdit", bakeLatest);
  const bakeAfterLightEditTask = profTask("lightBakeAfterLightEdit", bakeLatest);

  function bindRebake() {
    // baked again when its settings change (see the effect on them)
    rebakeRef.current = bakeLatest;
  }

  function dispose() {
    offStage();
    clearTimeout(stageTimer);
    updateSunBeams = undefined;
    clearBakeTimers();
    cancelBake?.();
    probeDebug.dispose();
    currentGrid = undefined;
    rebakeRef.current = null;
  }

  return { start, bindRebake, bakeSoon, bakeAfterLightEdit, hasPendingBake, updateProbeDebug, dispose };
}
