export const FRAME_SECTIONS = [
  "waterLights", "camera", "sightVisibility", "lightPool", "materials",
  "vegetationImpostors", "propsLod", "particlesSmoke", "weatherLightning",
  "reflections", "postProcessing", "matrixWorld", "mainRender", "statsCallback", "actorsAndEditor", "audio",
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
const MAX_SPIKES = 20;
const INFO_KEYS = ["calls", "triangles", "programs", "textures", "geometries"] as const;

export function createFrameProfiler(now: () => number) {
  const sections = new Map(FRAME_SECTIONS.map(name => [name, new Float64Array(CAPACITY)] as const));
  const sectionSeries = Array.from(sections.values());
  const total = new Float64Array(CAPACITY);
  const hasRenderInfo = new Uint8Array(CAPACITY);
  const infoValues = INFO_KEYS.map(() => new Float64Array(CAPACITY));
  const infoDeltas = INFO_KEYS.map(() => new Float64Array(CAPACITY));
  const stack = new Array<FrameSection>(FRAME_SECTIONS.length);
  let depth = 0;
  let frames = 0;
  let slot = 0;
  let frameStart = 0;
  let sectionStart = 0;
  let active = false;
  let info: RenderInfo | undefined;
  let previousInfo: RenderInfo | undefined;
  let drawCalls = 0;
  let triangles = 0;
  let rendered = false;

  function frameStartRecording(renderInfo?: RenderInfo) {
    slot = frames % CAPACITY;
    for (let i = 0; i < sectionSeries.length; i++) sectionSeries[i][slot] = 0;
    depth = 0;
    info = renderInfo;
    rendered = false;
    active = true;
    frameStart = now();
  }

  // Charge elapsed time to the innermost section so shares don't overlap.
  function pauseSection(at: number) {
    if (depth > 0) sections.get(stack[depth - 1])![slot] += at - sectionStart;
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
    total[slot] = at - frameStart;
    hasRenderInfo[slot] = rendered ? 1 : 0;
    if (rendered && info) {
      const previous = (slot + CAPACITY - 1) % CAPACITY;
      const comparable = frames > 0 && previousInfo === info && hasRenderInfo[previous];
      infoValues[0][slot] = drawCalls;
      infoValues[1][slot] = triangles;
      infoValues[2][slot] = info.programs?.length ?? 0;
      infoValues[3][slot] = info.memory.textures;
      infoValues[4][slot] = info.memory.geometries;
      for (let i = 0; i < INFO_KEYS.length; i++) {
        infoDeltas[i][slot] = comparable ? infoValues[i][slot] - infoValues[i][previous] : NaN;
      }
    }
    previousInfo = info;
    info = undefined;
    active = false;
    frames++;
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
    return { frames: count, total: { med, p95 }, sections: rows };
  }

  function spikes(thresholdMs = 12) {
    const results = [];
    for (let age = 0; age < Math.min(CAPACITY, frames) && results.length < MAX_SPIKES; age++) {
      const frame = frames - age;
      const index = (frame - 1) % CAPACITY;
      if (total[index] <= thresholdMs) continue;
      const breakdown = Object.fromEntries(Array.from(sections, ([name, series]) => [name, series[index]]));
      const renderInfo = hasRenderInfo[index] ? {
        ...Object.fromEntries(INFO_KEYS.map((key, i) => [key, infoValues[i][index]])),
        delta: Number.isNaN(infoDeltas[0][index]) ? null
          : Object.fromEntries(INFO_KEYS.map((key, i) => [key, infoDeltas[i][index]])),
      } : undefined;
      results.push({ frame, total: total[index], sections: breakdown, renderInfo });
    }
    return results;
  }

  function reset() {
    frames = 0;
    active = false;
    info = previousInfo = undefined;
  }

  return { frameStart: frameStartRecording, frameEnd: frameEndRecording, begin, end, reset, summary, spikes };
}
