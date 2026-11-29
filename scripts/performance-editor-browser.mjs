import { chromium } from "playwright-core";
import { editorPerformanceFixture } from "./editor-performance-fixture.mjs";

const origin = process.argv[2] ?? "http://127.0.0.1:3184";
const size = Number(process.argv[3] ?? 24);
const samples = Number(process.argv[4] ?? 8);
const mode = process.argv[5] ?? "software";
const captures = process.argv[6] === "captures";
const reflections = process.argv[6] === "no-reflections" ? "off" : "cubemap";
if (![24, 48, 96].includes(size) || !Number.isInteger(samples) || samples < 2 || samples > 30 || !["software", "chrome"].includes(mode) || (process.argv[6] && !captures && reflections !== "off")) {
  throw new Error("Usage: node scripts/performance-editor-browser.mjs [origin] [24|48|96] [2–30 samples per edit] [software|chrome] [captures|no-reflections]");
}

const viewport = { width: 800, height: 560 };
const mapId = "reflectiontest-room1";
const fixture = { ...editorPerformanceFixture(size), lightGridDensity: 3 };
const prefix = "voidcrew:edit:";
const round = ms => Math.round(ms * 10) / 10;
const browser = await chromium.launch(mode === "chrome" ? { channel: "chrome", headless: false } : {
  channel: "msedge",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

try {
  const context = await browser.newContext({ viewport, locale: "hu-HU", serviceWorkers: "block" });
  await context.addInitScript(reflectionMode => localStorage.setItem("voidcrew.graphics", JSON.stringify({
    particleQuality: 0, wallDetail: 16, pixelRatioCap: 0.5, particleEvery: 3,
    viewDistanceCap: 5, lodScale: 1, antialias: 0, lightPool: 2, normalMaps: 1, reflectionMode,
  })), reflections);
  // The two Vite imports are used separately by the game and the map store.
  // Serve the same fixture to both without modifying any saved map.
  await context.route(url => url.pathname.endsWith(`/scifi/${mapId}.json`), route => {
    const url = new URL(route.request().url());
    const value = url.searchParams.has("raw") ? JSON.stringify(fixture) : fixture;
    return route.fulfill({ contentType: "application/javascript", body: `export default ${JSON.stringify(value)};` });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const url = new URL("/voidcrew/", origin);
  url.search = new URLSearchParams({ world: "scifi", map: mapId, play: "off", shared: "none", editorPerf: "1" });
  if (captures) url.searchParams.set("roomCapturePerf", "1");
  await page.goto(url.href, { waitUntil: "commit", timeout: 120_000 });
  await page.waitForFunction(() => window.__voidcrewBuild?.readyAt > 0, undefined, { timeout: 150_000 });
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })));
  await page.waitForFunction(() => typeof window.__voidcrewMeasureEdit === "function");
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const graphics = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const gl = canvas?.getContext("webgl2");
    if (!canvas || !gl) throw new Error("Viewport WebGL context missing");
    const rendererInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = rendererInfo && gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL);
    return { renderer, gpuTimer: !!gl.getExtension("EXT_disjoint_timer_query_webgl2"), canvas: [canvas.width, canvas.height] };
  });
  if (mode === "chrome" && (!graphics.renderer || /swiftshader|software|warp|basic render|llvmpipe/i.test(graphics.renderer))) {
    throw new Error(`Hardware WebGL required, got ${graphics.renderer ?? "unknown renderer"}`);
  }

  console.log(JSON.stringify({ type: "environment", mode, reflections, ...graphics, browser: browser.version(), viewport, size, samples, lights: fixture.lights.length, props: fixture.props.length }));
  const rows = { light: [], prop: [] };
  for (let sample = 0; sample <= samples; sample++) {
    for (const kind of (sample % 2 ? ["prop", "light"] : ["light", "prop"])) {
      await page.evaluate(({ kind, sample, prefix }) => {
        for (const entry of performance.getEntriesByType("mark")) {
          if (entry.name.startsWith(prefix)) performance.clearMarks(entry.name);
        }
        performance.clearMeasures("voidcrew:room-capture:face");
        performance.clearMeasures("voidcrew:room-capture:filter");
        performance.clearMeasures("voidcrew:room-capture:total");
        window.__voidcrewMeasureEdit(kind, sample + 1);
      }, { kind, sample, prefix });
      await page.waitForFunction(prefix => !!performance.getEntriesByName(`${prefix}full-bake-end`).length, prefix, { timeout: 120_000 });
      if (captures) await page.waitForFunction(prefix => {
        const full = performance.getEntriesByName(`${prefix}full-bake-end`).at(-1);
        const capture = performance.getEntriesByName(`${prefix}room-capture-complete`).at(-1);
        return full && capture && capture.startTime >= full.startTime;
      }, prefix, { timeout: 120_000 });
      const { marks, fullDensity, gpuDraw, reactRender, assetTreeRenders, terrainBuilds, earlyValidations, roomCaptures, capturePhases } = await page.evaluate(async prefix => {
        const { stopEditorPerformance } = await import("/voidcrew/src/editor/editPerformance.ts");
        stopEditorPerformance();
        const marks = performance.getEntriesByType("mark").filter(entry => entry.name.startsWith(prefix));
        const timestamps = Object.fromEntries(marks.map(entry => [entry.name.slice(prefix.length), entry.startTime]));
        const beforeFrame = phase => marks.filter(entry => entry.name === `${prefix}${phase}` && entry.startTime <= timestamps.frame);
        const captureStarts = marks.filter(entry => entry.name === `${prefix}room-capture-start`);
        const captureEnds = marks.filter(entry => entry.name === `${prefix}room-capture-end`);
        const capturePhases = Object.fromEntries(["filter", "total"].flatMap(phase => {
          const measure = performance.getEntriesByName(`voidcrew:room-capture:${phase}`).at(-1);
          return measure ? [[phase, measure.duration]] : [];
        }));
        const faces = performance.getEntriesByName("voidcrew:room-capture:face").slice(-6);
        if (faces.length) {
          capturePhases.faces = faces.reduce((sum, face) => sum + face.duration, 0);
          capturePhases.programs = faces.reduce((sum, face) => sum + face.detail.programsAdded, 0);
        }
        return {
          marks: timestamps,
          fullDensity: marks.findLast(entry => entry.name === `${prefix}full-bake-density`)?.detail,
          gpuDraw: marks.findLast(entry => entry.name === `${prefix}gpu-draw`)?.detail,
          reactRender: marks.filter(entry => entry.name === `${prefix}react-render` &&
            entry.startTime >= timestamps["store-end"] && entry.startTime <= timestamps["viewport-start"])
            .reduce((total, entry) => total + entry.detail, 0),
          assetTreeRenders: beforeFrame("asset-tree-render").length,
          terrainBuilds: beforeFrame("minimap-terrain").length,
          earlyValidations: beforeFrame("validation-start").length,
          roomCaptures: captureStarts.map((entry, i) => [entry.startTime, captureEnds[i].startTime]),
          capturePhases,
        };
      }, prefix);
      const times = {
        store: marks["store-end"] - marks["store-start"],
        reactToViewport: marks["viewport-start"] - marks["store-end"],
        reactRender,
        viewportUpdate: marks["viewport-end"] - marks["viewport-start"],
        frameWait: marks["frame-start"] - marks["viewport-end"],
        framePreparation: marks["draw-start"] - marks["frame-start"],
        drawSubmission: marks["draw-end"] - marks["draw-start"],
        firstFrame: marks.frame - marks.input,
        bakeQueue: (marks["quick-bake-start"] ?? marks["full-bake-start"]) - marks["bake-queued"],
        fullBake: marks["full-bake-end"] - marks["full-bake-start"],
        firstLightingApplied: (marks["quick-bake-end"] ?? marks["full-bake-end"]) - marks.input,
        lightingApplied: marks["full-bake-end"] - marks.input,
      };
      if (marks["quick-bake-end"]) times.quickBake = marks["quick-bake-end"] - marks["quick-bake-start"];
      if (marks["validation-end"]) {
        times.validation = marks["validation-end"] - marks["validation-start"];
        times.validationReady = marks["validation-end"] - marks.input;
      }
      if (typeof gpuDraw === "number") times.gpuDraw = gpuDraw;
      if (roomCaptures.length) {
        times.roomCaptureSlicesBeforeFullBake = roomCaptures.filter(([start]) => start < marks["full-bake-end"]).length;
        times.roomCaptureMaxSliceCpu = Math.max(...roomCaptures.map(([start, end]) => end - start));
        times.roomCaptureTotalCpu = roomCaptures.reduce((sum, [start, end]) => sum + end - start, 0);
        times.firstRoomCapture = roomCaptures[0][0] - marks.input;
        if (capturePhases.faces !== undefined) times.roomCaptureFacesCpu = capturePhases.faces;
        if (capturePhases.filter !== undefined) times.roomCaptureFilterCpu = capturePhases.filter;
        if (capturePhases.total !== undefined) times.roomCaptureElapsed = capturePhases.total;
        if (capturePhases.programs !== undefined) times.roomCaptureProgramsAdded = capturePhases.programs;
      }
      if (Object.values(times).some(value => !Number.isFinite(value) || value < 0)) throw new Error(`Invalid ${kind} timing: ${JSON.stringify(marks)}`);
      if (fullDensity !== fixture.lightGridDensity || !("quickBake" in times)) {
        throw new Error(`${kind}: expected both quick and density-${fixture.lightGridDensity} bakes, final density was ${fullDensity}`);
      }
      if (sample > 0) rows[kind].push(times);
      console.log(JSON.stringify({ type: "sample", kind, warmup: sample === 0, fullDensity, assetTreeRenders, terrainBuilds, earlyValidations, ...times }));
    }
  }
  if (errors.length) throw new Error(errors.join("\n"));
  for (const [kind, records] of Object.entries(rows)) {
    const keys = new Set(records.flatMap(Object.keys));
    const timings = Object.fromEntries([...keys].map(key => {
      const sorted = records.map(record => record[key]).filter(Number.isFinite).sort((a, b) => a - b);
      return [key, [0.5, 0.95].map(p => round(sorted[Math.ceil(p * sorted.length) - 1]))];
    }));
    console.log(JSON.stringify({ type: "summary", kind, quantiles: ["p50", "p95"], gpuSamples: records.filter(record => "gpuDraw" in record).length, timings }));
  }
} finally {
  await browser.close();
}
