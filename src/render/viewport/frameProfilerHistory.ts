export const FRAME_SECTIONS = [
  "waterLights", "camera", "sightVisibility", "lightPool", "materials",
  "vegetationImpostors", "particlesSmoke", "weatherLightning",
  "reflections", "postProcessing", "matrixWorld", "mainRender", "statsCallback", "actorsAndEditor", "audio",
  "frameSetup", "staticMatrices", "sceneObjectSample", "freeMovement", "doorAnimation", "sceneStage",
  "sightRecompute", "sightApply", "lightProbes", "lightGrid", "lightFixtures", "layerVisibility", "topdownSprites",
  "propLodSwap", "propInstances", "propInstanceRebuild", "shadowPlacement", "propShadowSync", "propShadowBatchRebuild",
  "vegetationImpostorBake", "roomCapture", "textureUpload", "bufferUpload", "shaderCompile", "raycastBvhBuild",
  "reactCallbacks", "minimapSightPublish", "minimapRender", "scenePreviewCopy", "renderSetup", "frameTiming",
] as const;
export type FrameSection = typeof FRAME_SECTIONS[number];

// Keep the recorder independent of Three.js and the browser.
interface RenderInfo {
  autoReset: boolean;
  render: { calls: number; triangles: number };
  programs: readonly unknown[] | null;
  memory: { textures: number; geometries: number };
}

const CAPACITY = 600;
const MAX_SPIKES = 30;
const TASK_CAPACITY = 200;
const INFO_KEYS = ["calls", "triangles", "programs", "textures", "geometries"] as const;
type InfoValues = Record<typeof INFO_KEYS[number], number>;
type Spike = {
  frame: number;
  total: number;
  other: number;
  sections: Record<FrameSection, number>;
  renderInfo?: InfoValues & { delta: Omit<InfoValues, "calls" | "triangles"> & { calls: number | null; triangles: number | null } };
};
type Task = { name: string; duration: number };

export function createFrameProfiler(now: () => number) {
  const sections = new Map(FRAME_SECTIONS.map(name => [name, new Float64Array(CAPACITY)] as const));
  const sectionSeries = Array.from(sections.values());
  const total = new Float64Array(CAPACITY);
  const other = new Float64Array(CAPACITY);
  const largest: Spike[] = [];
  const taskRing = new Array<Task>(TASK_CAPACITY);
  const stack = new Array<FrameSection>(FRAME_SECTIONS.length);
  let depth = 0;
  let frames = 0;
  let slot = 0;
  let frameStart = 0;
  let taskCount = 0;
  let generation = 0;
  let sectionStart = 0;
  let sectionTotal = 0;
  let active = false;
  let info: RenderInfo | undefined;
  let previousInfo: RenderInfo | undefined;
  let drawCalls = 0;
  let triangles = 0;
  let rendered = false;
  let startPrograms = 0;
  let startTextures = 0;
  let startGeometries = 0;
  let previousCalls = 0;
  let previousTriangles = 0;

  function frameStartRecording(renderInfo?: RenderInfo) {
    frameStart = now();
    slot = frames % CAPACITY;
    for (let i = 0; i < sectionSeries.length; i++) sectionSeries[i][slot] = 0;
    depth = 0;
    sectionTotal = 0;
    info = renderInfo;
    startPrograms = info?.programs?.length ?? 0;
    startTextures = info?.memory.textures ?? 0;
    startGeometries = info?.memory.geometries ?? 0;
    rendered = false;
    active = true;
  }

  // Charge elapsed time to the innermost section so shares don't overlap.
  function pauseSection(at: number) {
    if (depth > 0) {
      const duration = at - sectionStart;
      sections.get(stack[depth - 1])![slot] += duration;
      sectionTotal += duration;
    }
    sectionStart = at;
  }

  function begin(name: FrameSection) {
    if (!active) return;
    pauseSection(now());
    stack[depth++] = name;
    if (name === "mainRender" && info) {
      drawCalls = info.autoReset ? 0 : info.render.calls;
      triangles = info.autoReset ? 0 : info.render.triangles;
    }
  }

  function end(name: FrameSection) {
    if (!active || stack[depth - 1] !== name) return;
    pauseSection(now());
    depth--;
    if (name === "mainRender" && info) {
      drawCalls = info.render.calls - drawCalls;
      triangles = info.render.triangles - triangles;
      rendered = true;
    }
  }

  function frameEndRecording() {
    if (!active) return;
    const at = now();
    pauseSection(at);
    const duration = at - frameStart;
    total[slot] = duration;
    other[slot] = Math.max(0, duration - sectionTotal);
    frames++;
    if (largest.length < MAX_SPIKES || duration > largest[MAX_SPIKES - 1].total) {
      const programs = info?.programs?.length ?? 0;
      const textures = info?.memory.textures ?? 0;
      const geometries = info?.memory.geometries ?? 0;
      const comparable = rendered && previousInfo === info;
      const renderInfo = info && {
        calls: rendered ? drawCalls : 0, triangles: rendered ? triangles : 0, programs, textures, geometries,
        delta: {
          calls: comparable ? drawCalls - previousCalls : null,
          triangles: comparable ? triangles - previousTriangles : null,
          programs: programs - startPrograms,
          textures: textures - startTextures,
          geometries: geometries - startGeometries,
        },
      };
      const breakdown = Object.fromEntries(Array.from(sections, ([name, series]) => [name, series[slot]])) as Spike["sections"];
      largest.push({ frame: frames, total: duration, other: other[slot], sections: breakdown, renderInfo });
      largest.sort((a, b) => b.total - a.total || b.frame - a.frame);
      if (largest.length > MAX_SPIKES) largest.pop();
    }
    if (rendered) {
      previousInfo = info;
      previousCalls = drawCalls;
      previousTriangles = triangles;
    }
    info = undefined;
    active = false;
  }

  function stats(series: Float64Array, count: number) {
    if (!count) return { med: 0, p95: 0, sum: 0 };
    const sorted = series.slice(0, count).sort();
    const middle = Math.floor(count / 2);
    return {
      med: count % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
      p95: sorted[Math.ceil(count * 0.95) - 1],
      sum: sorted.reduce((sum, ms) => sum + ms, 0),
    };
  }

  function summary() {
    const count = Math.min(CAPACITY, frames);
    const { med, p95, sum: totalMs } = stats(total, count);
    const rows = Array.from(sections, ([name, series]) => {
      const { med, p95, sum } = stats(series, count);
      return { name, med, p95, "share%": totalMs > 0 ? 100 * sum / totalMs : 0 };
    }).sort((a, b) => b.med - a.med);
    const uncovered = stats(other, count);
    return { frames: count, total: { med, p95 }, other: { med: uncovered.med, p95: uncovered.p95 }, sections: rows };
  }

  function spikes(thresholdMs = 12) {
    return largest.filter(row => row.total > thresholdMs).map(row => ({
      ...row,
      sections: { ...row.sections },
      renderInfo: row.renderInfo && { ...row.renderInfo, delta: { ...row.renderInfo.delta } },
    }));
  }

  function task<This, Args extends unknown[], Result>(name: string, fn: (this: This, ...args: Args) => Result) {
    return function (this: This, ...args: Args): Result {
      const started = now();
      const taskGeneration = generation;
      try {
        return fn.apply(this, args);
      } finally {
        if (taskGeneration === generation) {
          taskRing[taskCount++ % TASK_CAPACITY] = { name, duration: now() - started };
        }
      }
    };
  }

  // Synchronous work that can run inside a frame or in a later callback.
  function work<This, Args extends unknown[], Result>(name: FrameSection, fn: (this: This, ...args: Args) => Result) {
    const recordTask = task(name, fn);
    return function (this: This, ...args: Args): Result {
      if (!active) return recordTask.apply(this, args);
      begin(name);
      try {
        return fn.apply(this, args);
      } finally {
        end(name);
      }
    };
  }

  function tasks(minMs = 0) {
    const results: Task[] = [];
    for (let age = 0; age < Math.min(TASK_CAPACITY, taskCount); age++) {
      const entry = taskRing[(taskCount - age - 1) % TASK_CAPACITY];
      if (entry.duration >= minMs) results.push({ ...entry });
    }
    return results;
  }

  function reset() {
    frames = 0;
    taskCount = 0;
    generation++;
    largest.length = 0;
    active = false;
    info = previousInfo = undefined;
  }

  return { frameStart: frameStartRecording, frameEnd: frameEndRecording, begin, end, reset, summary, spikes, task, work, tasks };
}
