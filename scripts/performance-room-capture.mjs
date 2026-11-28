import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.argv[2] ?? "http://127.0.0.1:3199";
const samples = Number(process.argv[3] ?? 3);
if (!Number.isInteger(samples) || samples < 1 || samples > 15) {
  throw new Error("Usage: node scripts/performance-room-capture.mjs [origin] [1–15 cold Chrome runs]");
}

const map = "reflectiontest-room1";
const viewport = { width: 960, height: 640 };
const url = new URL("/voidcrew/", origin);
url.search = new URLSearchParams({ world: "scifi", map, shared: "none", play: "off", roomCapturePerf: "1" });
const round = ms => Math.round(ms * 10) / 10;
const rows = [];

for (let sample = 1; sample <= samples; sample++) {
  const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--mute-audio"] });
  try {
    const context = await browser.newContext({ viewport, serviceWorkers: "block" });
    await context.route("**/*", route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
    await context.addInitScript(() => {
      localStorage.setItem("voidcrew.graphics", JSON.stringify({
        particleQuality: 0.5, wallDetail: 32, pixelRatioCap: 1.25, particleEvery: 2,
        viewDistanceCap: 6, lodScale: 1, antialias: 0, lightPool: 4, normalMaps: 1, reflectionMode: "cubemap",
      }));
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (/Shader Error|GL_INVALID|room capture failed/.test(message.text())) errors.push(message.text());
    });
    await page.goto(url.href, { waitUntil: "commit", timeout: 120_000 });
    await page.waitForFunction(() => performance.getEntriesByName("voidcrew:room-capture:total").length > 0,
      undefined, { timeout: 120_000 });
    const result = await page.evaluate(() => {
      const prefix = "voidcrew:room-capture:";
      const first = phase => performance.getEntriesByName(prefix + phase)[0];
      const total = first("total");
      const faces = performance.getEntriesByName(prefix + "face").filter(entry =>
        entry.startTime >= total.startTime && entry.startTime < total.startTime + total.duration);
      const filter = performance.getEntriesByName(prefix + "filter").find(entry =>
        entry.startTime >= total.startTime && entry.startTime < total.startTime + total.duration);
      const canvas = document.querySelector("canvas");
      const gl = canvas?.getContext("webgl2");
      const gpu = gl?.getExtension("WEBGL_debug_renderer_info");
      return {
        renderer: gpu && gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL),
        canvas: canvas && [canvas.width, canvas.height],
        readyAt: window.__voidcrewBuild?.readyAt,
        captureAt: first("total").startTime,
        faceSize: first("total").detail.faceSize,
        faces: faces.map(entry => ({ index: entry.detail.face, ms: entry.duration, programs: entry.detail.programsAdded })),
        filter: filter.duration,
        total: total.duration,
      };
    });
    assert(result.renderer && !/swiftshader|software|warp|basic render|llvmpipe/i.test(result.renderer),
      `Hardware WebGL required, got ${result.renderer}`);
    assert.equal(result.faceSize, 64);
    assert.deepEqual(result.faces.map(face => face.index), [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(errors, []);
    const { renderer, canvas, faceSize } = result;
    const byFace = result.faces.map(({ index, ms, programs }) => ({
      side: ["+X", "-X", "+Y", "-Y", "+Z", "-Z"][index], ms: round(ms), programs,
    }));
    const times = {
      afterReady: round(result.captureAt - result.readyAt),
      faces: round(result.faces.reduce((total, face) => total + face.ms, 0)),
      maxSlice: round(Math.max(result.filter, ...result.faces.map(face => face.ms))),
      filter: round(result.filter), total: round(result.total),
    };
    rows.push(times);
    console.log(JSON.stringify({ type: "sample", sample, map, renderer, canvas, faceSize, ...times, byFace }));
  } finally {
    await browser.close();
  }
}

const p50 = key => rows.map(row => row[key]).sort((a, b) => a - b)[Math.ceil(rows.length / 2) - 1];
console.log(JSON.stringify({ type: "summary", samples, p50: Object.fromEntries(Object.keys(rows[0]).map(key => [key, p50(key)])) }));
