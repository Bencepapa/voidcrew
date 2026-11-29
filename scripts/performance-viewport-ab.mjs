import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { editorPerformanceFixture } from "./editor-performance-fixture.mjs";

// Overlay historical source in Vite so both variants share the fixture,
// dependencies and assets without altering the working tree.
const matrixReuse = process.argv[2] === "--crate-matrices";
const crates = matrixReuse || process.argv[2] === "--crates";
const grass = process.argv[2] === "--grass";
const propTrial = crates || grass;
const revision = propTrial ? "HEAD" : process.argv[2] ?? "60141d3";
assert(propTrial || /^[0-9a-f]{7,40}$/i.test(revision), "Expected a baseline commit hash, --crates, --crate-matrices or --grass");
const baseline = execFileSync("git", ["rev-parse", "--verify", revision], { encoding: "utf8" }).trim();
const changed = execFileSync("git", ["diff", "--name-only", baseline, "HEAD"], { encoding: "utf8" }).trim().split(/\r?\n/)
  .filter(file => file.startsWith("src/") && !file.endsWith(".test.ts"));
const historical = new Map();
for (const file of changed) {
  if (execFileSync("git", ["ls-tree", "--name-only", baseline, "--", file], { encoding: "utf8" }).trim()) {
    historical.set(file, execFileSync("git", ["show", `${baseline}:${file}`], { encoding: "utf8" }));
  }
}

const map = grass ? "grass-instancing-test" : crates ? "instancing-test" : "reflectiontest-room1";
const fixture = { ...editorPerformanceFixture(48), lightGridDensity: 3 };
const round = value => Math.round(value * 100) / 100;
const quantiles = values => {
  const sorted = values.toSorted((a, b) => a - b);
  return [0.5, 0.95].map(q => round(sorted[Math.ceil(q * sorted.length) - 1]));
};

function walkProbe() {
  const original = window.requestAnimationFrame;
  window.requestAnimationFrame = callback => original.call(window, time => {
    const run = window.__walk;
    if (!run || callback.name !== "animate") return callback(time);
    const { gl, ext } = run;
    run.pending = run.pending.filter(query => {
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) run.gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
      return false;
    });
    const query = ext && run.pending.length < 12 && gl.createQuery();
    if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    const start = performance.now();
    try { callback(time); }
    finally {
      run.cpu.push(performance.now() - start);
      if (query) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        run.pending.push(query);
      }
      if (run.last !== undefined) run.frames.push(time - run.last);
      run.last = time;
    }
  });
}

async function walk(origin, variant) {
  const browser = await chromium.launch({ channel: "chrome", headless: false });
  try {
    const context = await browser.newContext({ viewport: { width: 800, height: 560 }, serviceWorkers: "block" });
    await context.addInitScript(walkProbe);
    await context.addInitScript(() => localStorage.setItem("voidcrew.graphics", JSON.stringify({
      particleQuality: 0, wallDetail: 16, pixelRatioCap: 0.5, particleEvery: 3,
      viewDistanceCap: 5, lodScale: 1, antialias: 0, lightPool: 2, normalMaps: 1, reflectionMode: "off",
    })));
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(origin).origin) return route.abort();
      if (propTrial || !url.pathname.endsWith(`/scifi/${map}.json`)) return route.continue();
      const value = url.searchParams.has("raw") ? JSON.stringify(fixture) : fixture;
      return route.fulfill({ contentType: "application/javascript", body: `export default ${JSON.stringify(value)};` });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const url = new URL(`/voidcrew/?world=${grass ? "fantasy" : "scifi"}&map=${map}&play=off&shared=none&reflectionTest=0`, origin);
    if (grass && variant === "after") url.searchParams.set("grassInstances", "1");
    if (crates && variant === "after") url.searchParams.set("crateInstances", "1");
    if (matrixReuse && variant === "before") url.searchParams.set("crateInstances", "always-upload");
    await page.goto(url.href, { waitUntil: "commit" });
    await page.waitForFunction(() => window.__voidcrewBuild?.readyAt > 0, undefined, { timeout: 150_000 });
    await page.waitForTimeout(1_500);
    const startDraw = propTrial ? await page.evaluate(() => window.__voidcrewRenderInfo()) : undefined;
    await page.evaluate(() => {
      const gl = document.querySelector("canvas").getContext("webgl2");
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      window.__walk = { gl, ext, pending: [], frames: [], cpu: [], gpu: [] };
    });
    const route = propTrial ? Array(14).fill("w") : ["w", "w", "w", "e", "w", "w", "e", "w", "w", "w", "e", "w", "w", "e"];
    for (const key of route) {
      await page.keyboard.press(key);
      await page.waitForTimeout(240);
    }
    const result = await page.evaluate(() => {
      const { frames, cpu, gpu, gl, pending } = window.__walk;
      delete window.__walk;
      pending.forEach(query => gl.deleteQuery(query));
      const group = window.__voidcrewScene;
      return { frames, cpu, gpu, renderer: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL),
        canvas: [gl.drawingBufferWidth, gl.drawingBufferHeight], objects: group.children.length };
    });
    assert.deepEqual(errors, []);
    assert(result.frames.length >= 30 && result.gpu.length >= 30, "Expected at least 30 frame and GPU samples");
    assert(!/swiftshader|software|warp|basic render|llvmpipe/i.test(result.renderer));
    const endDraw = propTrial ? await page.evaluate(() => window.__voidcrewRenderInfo()) : undefined;
    return { count: result.frames.length, frame: quantiles(result.frames), cpu: quantiles(result.cpu),
      gpu: quantiles(result.gpu), renderer: result.renderer, browser: browser.version(), canvas: result.canvas, objects: result.objects,
      startDraw, endDraw };
  } finally {
    await browser.close();
  }
}

function edits(origin) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["scripts/performance-editor-browser.mjs", origin, "48", "4", "chrome", "no-reflections"],
      { stdio: ["ignore", "pipe", "inherit"] });
    let output = "";
    child.stdout.on("data", chunk => { output += chunk; });
    child.on("error", reject);
    child.on("close", code => {
      if (code !== 0) return reject(new Error(output));
      try {
        resolve(output.trim().split(/\r?\n/).map(line => JSON.parse(line))
          .filter(row => row.type === "summary"));
      } catch (error) { reject(error); }
    });
  });
}

for (const [index, variant] of ["before", "after", "after", "before"].entries()) {
  const server = await createServer({
    configLoader: "runner",
    server: { host: "127.0.0.1", port: 0, watch: null },
    plugins: [{
      name: "viewport-ab-baseline",
      enforce: "pre",
      transform(source, id) {
        if (variant !== "before") return;
        for (const [file, content] of historical) {
          if (id.endsWith(`/${file}`)) return { code: content, map: null };
        }
      },
    }],
  });
  try {
    await server.listen();
    const origin = server.resolvedUrls.local[0];
    console.log(JSON.stringify({ run: index + 1, variant, scenario: "walk", ...(await walk(origin, variant)) }));
    if (!propTrial) console.log(JSON.stringify({ run: index + 1, variant, scenario: "edits", results: await edits(origin) }));
  } finally {
    await server.close();
  }
}
