import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.argv[2] ?? "http://127.0.0.1:3199";
const samples = Number(process.argv[3] ?? 3);
const mode = process.argv[4] ?? "baseline";
if (!Number.isInteger(samples) || samples < 1 || samples > 15 || !["baseline", "precompile", "ab", "publish-ab", "presentation-ab", "filter-ab"].includes(mode)) {
  throw new Error("Usage: node scripts/performance-room-capture.mjs [origin] [1–15 cold Chrome runs] [baseline|precompile|ab|publish-ab|presentation-ab|filter-ab]");
}

const map = "reflectiontest-room1";
const viewport = { width: 960, height: 640 };
const url = new URL("/voidcrew/", origin);
url.search = new URLSearchParams({ world: "scifi", map, shared: "none", play: "off", roomCapturePerf: "1" });
const round = ms => Math.round(ms * 10) / 10;
const rows = new Map();

for (let sample = 1; sample <= samples; sample++) {
  const variant = mode === "filter-ab" ? (sample % 2 ? "cold-filter" : "prepared-filter")
    : mode === "presentation-ab" ? (sample % 2 ? "on-demand" : "prepared")
    : mode === "publish-ab" ? (sample % 2 ? "same-frame" : "next-frame")
    : mode === "ab" ? (sample % 2 ? "baseline" : "precompile") : mode;
  url.searchParams.set("roomCapturePrecompile", mode === "filter-ab" || mode === "presentation-ab" || mode === "publish-ab" || variant === "precompile" ? "1" : "0");
  url.searchParams.set("roomCaptureDeferPublish", mode === "filter-ab" || mode === "presentation-ab" || variant === "next-frame" ? "1" : "0");
  url.searchParams.set("roomCapturePreparePresentation", mode === "filter-ab" || variant === "prepared" ? "1" : "0");
  url.searchParams.set("roomCapturePrepareFilter", variant === "prepared-filter" ? "1" : "0");
  const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--mute-audio"] });
  try {
    const context = await browser.newContext({ viewport, serviceWorkers: "block" });
    await context.route("**/*", route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
    await context.addInitScript(() => {
      localStorage.setItem("voidcrew.graphics", JSON.stringify({
        particleQuality: 0.5, wallDetail: 32, pixelRatioCap: 1.25, particleEvery: 2,
        viewDistanceCap: 6, lodScale: 1, antialias: 0, lightPool: 4, normalMaps: 1, reflectionMode: "cubemap",
      }));
      const frames = window.__roomCaptureFrames = [];
      const track = now => { frames.push(now); requestAnimationFrame(track); };
      requestAnimationFrame(track);
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (/Shader Error|GL_INVALID|room capture failed/.test(message.text())) errors.push(message.text());
    });
    await page.goto(url.href, { waitUntil: "commit", timeout: 120_000 });
    await page.waitForFunction(() => performance.getEntriesByName("voidcrew:room-capture:present").length > 0,
      undefined, { timeout: 120_000 });
    const result = await page.evaluate(async () => {
      const prefix = "voidcrew:room-capture:";
      const first = phase => performance.getEntriesByName(prefix + phase)[0];
      const total = first("total");
      const present = first("present");
      const presentEnd = present.startTime + present.duration;
      const faces = performance.getEntriesByName(prefix + "face").filter(entry =>
        entry.startTime >= total.startTime && entry.startTime < total.startTime + total.duration);
      const filter = performance.getEntriesByName(prefix + "filter").find(entry =>
        entry.startTime >= total.startTime && entry.startTime < total.startTime + total.duration);
      const precompile = first("precompile-submit");
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const readyAt = window.__voidcrewBuild?.readyAt;
      const frames = window.__roomCaptureFrames;
      const gaps = frames.slice(1).map((end, i) => ({ start: frames[i], end, duration: end - frames[i] }))
        .filter(gap => gap.end >= readyAt && gap.start <= presentEnd);
      const maxGap = gaps.reduce((longest, gap) => gap.duration > longest.duration ? gap : longest);
      const canvas = document.querySelector("canvas");
      const gl = canvas?.getContext("webgl2");
      const gpu = gl?.getExtension("WEBGL_debug_renderer_info");
      return {
        renderer: gpu && gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL),
        canvas: canvas && [canvas.width, canvas.height],
        readyAt,
        captureAt: first("total").startTime,
        faceSize: first("total").detail.faceSize,
        faces: faces.map(entry => ({ index: entry.detail.face, ms: entry.duration, programs: entry.detail.programsAdded })),
        filter: filter.duration,
        filterCompile: first("filter-compile")?.duration ?? 0,
        filterPrograms: first("filter-compile")?.detail.programsAdded ?? 0,
        filteredAt: filter.startTime + filter.duration,
        present: present.duration,
        presentAt: presentEnd,
        presentationPrograms: present.detail.programsAdded,
        presentationCompile: first("presentation-compile")?.duration ?? 0,
        precompiledPresentationPrograms: first("presentation-compile")?.detail.programsAdded ?? 0,
        total: total.duration,
        longestGap: maxGap.duration,
        gapStartAfterReady: maxGap.start - readyAt,
        captureGap: Math.max(...gaps.filter(gap => gap.end >= total.startTime).map(gap => gap.duration)),
        precompile: precompile?.duration ?? 0,
        preparedPrograms: precompile?.detail.programsAdded ?? 0,
        compileWait: first("precompile-wait")?.duration ?? 0,
        parallelCompile: !!gl?.getExtension("KHR_parallel_shader_compile"),
      };
    });
    assert(result.renderer && !/swiftshader|software|warp|basic render|llvmpipe/i.test(result.renderer),
      `Hardware WebGL required, got ${result.renderer}`);
    assert.equal(result.faceSize, 64);
    assert.deepEqual(result.faces.map(face => face.index), [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(errors, []);
    const { renderer, canvas, faceSize, parallelCompile, preparedPrograms, presentationPrograms } = result;
    const byFace = result.faces.map(({ index, ms, programs }) => ({
      side: ["+X", "-X", "+Y", "-Y", "+Z", "-Z"][index], ms: round(ms), programs,
    }));
    const times = {
      readyAt: result.readyAt,
      filteredAt: round(result.filteredAt),
      reflectionAt: round(result.presentAt),
      afterReady: round(result.captureAt - result.readyAt),
      faces: round(result.faces.reduce((total, face) => total + face.ms, 0)),
      maxSlice: round(Math.max(result.precompile, result.filter, ...result.faces.map(face => face.ms))),
      filter: round(result.filter), filterCompile: round(result.filterCompile), filterPrograms: result.filterPrograms,
      total: round(result.total), present: round(result.present),
      longestGap: round(result.longestGap),
      captureGap: round(result.captureGap),
      gapStartAfterReady: round(result.gapStartAfterReady),
      precompile: round(result.precompile),
      compileWait: round(result.compileWait),
      presentationCompile: round(result.presentationCompile),
      precompiledPresentationPrograms: result.precompiledPresentationPrograms,
    };
    const timings = rows.get(variant) ?? [];
    timings.push(times);
    rows.set(variant, timings);
    console.log(JSON.stringify({ type: "sample", sample, variant, map, renderer, canvas, faceSize, parallelCompile, preparedPrograms, presentationPrograms, ...times, byFace }));
  } finally {
    await browser.close();
  }
}

for (const [variant, timings] of rows) {
  const p50 = key => timings.map(row => row[key]).sort((a, b) => a - b)[Math.ceil(timings.length / 2) - 1];
  console.log(JSON.stringify({ type: "summary", variant, samples: timings.length, p50: Object.fromEntries(Object.keys(timings[0]).map(key => [key, p50(key)])) }));
}
