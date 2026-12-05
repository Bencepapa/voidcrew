// What the light and particle effects cost, on the graphics card, with a camera that stands still.
//   node scripts/performance-effects.mjs [--large] [--rounds=N] [variant...]
// Variants (each its own browser run): fantasy, sun. Default: both.
// A run measures three views. In each, every step (an effect layer alone, or everything with a post-process on) is
// measured once a round, forth and back; what is reported is the median over the rounds, and each round's
// difference to its own baseline. Chrome runs without vsync, so the graphics card stays busy and at its full clock.
// --only=fog,all keeps to the named steps (with the baselines they are held against).
// Starts its own Vite server (no dev server needed) and a visible Chrome; run it with nothing else busy.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const VARIANTS = ["fantasy", "sun"];
const large = process.argv.includes("--large");
const chosen = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
const ROUNDS = Number(process.argv.find(arg => arg.startsWith("--rounds="))?.slice(9) ?? 6);
assert(chosen.every(name => VARIANTS.includes(name)), `Expected variants out of: ${VARIANTS.join(", ")}`);
const variants = chosen.length ? chosen : VARIANTS;
const SAMPLES = 150;
const only = process.argv.find(arg => arg.startsWith("--only="))?.slice(7).split(",");

const read = path => JSON.parse(readFileSync(path, "utf8"));
const SKY = { skyLightIntensity: 3, skyLightAzimuth: 0, skyLightElevation: 25, skyLightColor: "#ffe6b0" };

// an open 12x12 court with every effect in front of the camera
function courtFixture() {
  const at = (x, y, effect, rest = {}, height = 0.15) => ({ x, y, pos: [0, height, 0], effect, ...rest });
  const beam = (x, y) => at(x, y, "beam", { beam: { pitch: -90, length: 1.3, width: 0.9, height: 0.9, dust: 2, drift: 0.2, driftYaw: 90 } }, 0.95);
  return {
    ...read("src/maps/fantasy/grass-instancing-test.json"),
    name: "Effects benchmark",
    start: { x: 6, y: 10, facing: "N" },
    showTitle: false,
    textures: { wall: "fantasywall1", floor: "fantasyfloor1", ceiling: "sky" },
    layout: ["W".repeat(12), ...Array(10).fill("W..........W"), "W".repeat(12)],
    props: [],
    render: {
      ambientIntensity: 0.8, skyDomeIntensity: 1, bobEnabled: false, reliefMode: "smooth", ...SKY,
    },
    smokes: [
      beam(6, 3), beam(4, 4), beam(8, 4),
      at(3, 2, "fire", { density: 1 }), at(9, 2, "fire", { density: 1 }),
      at(4, 3, "smoke", { density: 1.5 }), at(8, 3, "smoke", { density: 1.5 }),
      at(5, 5, "groundfog", { spread: 3 }, 0.05), at(7, 5, "groundfog", { spread: 3 }, 0.05),
      at(5, 4, "petals", { spread: 1.5, density: 2, petalRest: 6 }, 0.9), at(7, 4, "petals", { spread: 1.5, density: 2, petalRest: 6 }, 0.9),
      at(5, 3, "motes", { density: 2, ownLight: 0.5 }, 0.8), at(7, 3, "motes", { density: 2 }, 0.8),
      at(4, 5, "fireflies", { density: 2, flyArea: 2 }, 0.5), at(8, 5, "fireflies", { density: 2, flyArea: 2 }, 0.5),
      at(6, 4, "force", { force: { radius: 1.5 } }, 0.4),
      at(6, 5, "haze", { haze: { width: 1.5, height: 1, strength: 1 } }, 0.1),
    ],
  };
}

// the sun through window openings: the crew deck, with its window texture opened to the sky for this run only
function sunFixture() {
  const deck = read("src/maps/scifi/deck0-crew.json");
  return { ...deck, showTitle: false, smokes: [], render: { ...deck.render, ...SKY, bobEnabled: false } };
}

const COURT = { world: "fantasy", map: "grass-instancing-test", views: [["far", 6, 10], ["near", 6, 5], ["inside", 6, 3]] };
const SUN = { world: "scifi", map: "deck0-crew", views: [["far", 5, 3], ["near", 5, 2], ["inside", 5, 1]] };
const LAYERS = ["sunShafts", "placedShafts", "smoke", "fire", "fog", "petals", "motes", "fireflies"];

const round2 = value => Math.round(value * 100) / 100;
const quantiles = values => {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted.length ? [0.5, 0.95].map(q => round2(sorted[Math.ceil(q * sorted.length) - 1])) : [];
};

// the post-processes a step can switch on over all the layers; "pipe" is the passes with nothing in them
const POST = { pipe: { pipe: true }, glow: { pipe: true, glow: true }, rays: { pipe: true, rays: true }, haze: { pipe: true, haze: true } };

// times every animation frame of the viewport on the CPU and on the graphics card
function frameProbe() {
  const original = window.requestAnimationFrame;
  window.requestAnimationFrame = callback => original.call(window, time => {
    const run = window.__probe;
    if (!run || callback.name !== "animate") return callback(time);
    const { gl, ext } = run;
    run.pending = run.pending.filter(query => {
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) run.gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
      return false;
    });
    const query = run.pending.length < 12 && gl.createQuery();
    if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    const start = performance.now();
    try { callback(time); }
    finally {
      run.cpu.push(performance.now() - start);
      if (query) { gl.endQuery(ext.TIME_ELAPSED_EXT); run.pending.push(query); }
      if (run.last !== undefined) run.frames.push(time - run.last);
      run.last = time;
    }
  });
}

// Added to smokeFire.ts for the run only: the particle systems handed to the page, and each one's update timed.
function instrument(source) {
  let code = source;
  for (const name of ["smoke", "fire", "petals", "motes", "mist", "flies"]) {
    const call = new RegExp(`\\b${name}\\.update\\(pdt,[^;]*\\);`);
    assert(call.test(code), `The update of ${name} moved`);
    code = code.replace(call, match => `{ const from = performance.now(); ${match} ((window as any).__fxCpu?.["${name}"] ?? []).push(performance.now() - from); }`);
  }
  const hook = "const every = Math.max(1, Math.round(s.particleEvery));";
  assert(code.includes(hook), "The particle hook moved");
  return code.replace(hook, `(window as any).__fx = { scene, smoke: smoke.mesh, fire: fire.mesh, fog: mist.mesh, petals: petals.mesh, motes: motes.mesh, fireflies: flies.mesh };\n    ${hook}`);
}

// Added to postPipeline.ts for the run only: which post-processes are on is up to the page.
function instrumentPost(source) {
  const fx = "(window as any).__fxPost";
  let code = source;
  const swap = (from, to) => { assert(code.includes(from), `Moved: ${from}`); code = code.replace(from, to); };
  swap("const glowing = (s: ViewportSettings) => ", `const glowing = (s: ViewportSettings) => !!${fx}?.pipe || `);
  swap("post.glow.glow = light.glow;", `post.glow.glow = ${fx}?.glow ? 1 : 0;`);
  swap("post.glow.threshold = light.threshold;", "post.glow.threshold = 0.8;");
  swap("post.glow.rays = !(light.rays > 0) ? 0", `post.glow.rays = ${fx}?.rays ? 1.5 * sunOnScreen(camera, s.skyLightAzimuth, s.skyLightElevation, post.glow.sun) : !!${fx} || !(light.rays > 0) ? 0`);
  swap("return s.particleQuality >= 0.5 && ", `return ${fx}?.haze && s.particleQuality >= 0.5 && `);
  return code;
}

// shows only the named layers (by the camera's drawing layers: the game's own `visible` flags stay as they are)
function showLayers(shown) {
  const fx = window.__fx;
  const draw = (object, on) => object.traverse(child => child.layers.set(on ? 0 : 31));
  for (const name of ["smoke", "fire", "fog", "petals", "motes", "fireflies"]) draw(fx[name], shown.includes(name));
  for (const group of fx.scene.children.filter(child => child.name === "sun-beams")) {
    const placed = group.children.some(child => child.material?.defines?.VOLUME !== undefined);
    draw(group, shown.includes(placed ? "placedShafts" : "sunShafts"));
  }
}

async function sample(page, shown, post) {
  await page.evaluate(showLayers, shown);
  await page.evaluate(post => { window.__fxPost = post; }, post ?? null);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const gl = document.querySelector("canvas").getContext("webgl2");
    window.__fxCpu = { smoke: [], fire: [], petals: [], motes: [], mist: [], flies: [] };
    window.__probe = { gl, ext: gl.getExtension("EXT_disjoint_timer_query_webgl2"), pending: [], frames: [], cpu: [], gpu: [] };
  });
  await page.waitForFunction(count => window.__probe.gpu.length >= count, SAMPLES, { timeout: 60_000 });
  return page.evaluate(() => {
    const { gl, pending, gpu, cpu, frames } = window.__probe;
    const particles = window.__fxCpu;
    delete window.__probe;
    delete window.__fxCpu;
    pending.forEach(query => gl.deleteQuery(query));
    return { gpu, cpu, frames, particles, canvas: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      renderer: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL) };
  });
}

async function measure(origin, variant) {
  const scene = variant === "sun" ? SUN : COURT;
  const level = variant === "sun" ? sunFixture() : courtFixture();
  const every = variant === "sun" ? ["none", "sunShafts"]
    : ["none", ...LAYERS.filter(name => name !== "sunShafts"), "all", ...Object.keys(POST)];
  const steps = only ? every.filter(step => step === "none" || only.includes(step)) : every;
  const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--disable-gpu-vsync", "--disable-frame-rate-limit"] });
  try {
    const context = await browser.newContext({ viewport: large ? { width: 2560, height: 1440 } : { width: 1280, height: 800 }, serviceWorkers: "block" });
    await context.addInitScript(frameProbe);
    await context.addInitScript(() => {
      let state = 12531;
      Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
      localStorage.setItem("voidcrew.graphics", JSON.stringify({
        particleQuality: 1, wallDetail: 16, pixelRatioCap: 1, particleEvery: 1, viewDistanceCap: 12,
        lodScale: 1, antialias: 0, lightPool: 2, normalMaps: 1, reflectionMode: "off",
      }));
    });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(origin).origin) return route.abort();
      if (!url.pathname.endsWith(`/${scene.world}/${scene.map}.json`)) return route.continue();
      const value = url.searchParams.has("raw") ? JSON.stringify(level) : level;
      return route.fulfill({ contentType: "application/javascript", body: `export default ${JSON.stringify(value)};` });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const url = new URL(`/voidcrew/?world=${scene.world}&map=${scene.map}&play=off&shared=none&reflectionTest=0&seed=12531`, origin);
    await page.goto(url.href, { waitUntil: "commit" });
    await page.waitForFunction(() => window.__voidcrewBuild?.readyAt > 0 && window.__fx, undefined, { timeout: 150_000 });
    for (const [view, x, y] of scene.views) {
      await page.evaluate(([x, y]) => window.__voidcrewTeleport(x, y, "N"), [x, y]);
      // (the light bake and the particles settle)
      await page.waitForTimeout(10_000);
      const samples = new Map(steps.map(step => [step, { rounds: [], cpu: [], particles: {} }]));
      let info;
      // (round 0 warms up: shaders compile and the card's clock settles; it is not counted)
      for (let round = 0; round <= ROUNDS; round++) {
        for (const step of round % 2 ? steps.toReversed() : steps) {
          const shown = step === "none" ? [] : step === "all" || POST[step] ? LAYERS : [step];
          const result = await sample(page, shown, POST[step]);
          if (!round) continue;
          const total = samples.get(step);
          total.rounds[round - 1] = quantiles(result.gpu)[0];
          total.cpu.push(...result.cpu);
          for (const [name, times] of Object.entries(result.particles)) (total.particles[name] ??= []).push(...times);
          info = { canvas: result.canvas, renderer: result.renderer };
        }
      }
      assert(!/swiftshader|software|warp|basic render|llvmpipe/i.test(info.renderer), "Expected the graphics card");
      if (process.env.VOID_EFFECT_SHOTS) {
        await page.evaluate(showLayers, LAYERS);
        await page.screenshot({ path: join(process.env.VOID_EFFECT_SHOTS, `${variant}-${view}.png`) });
      }
      for (const [step, total] of samples) {
        // a layer is held against no effects; a post-process against all of them without it, the others against the empty passes
        const base = !POST[step] ? "none" : step === "pipe" ? "all" : "pipe";
        const deltas = total.rounds.map((value, i) => value - samples.get(base).rounds[i]);
        console.log(JSON.stringify({ variant, view, step, base, ...info, gpu: quantiles(total.rounds)[0], over: quantiles(deltas)[0],
          overRange: [round2(Math.min(...deltas)), round2(Math.max(...deltas))], cpu: quantiles(total.cpu),
          ...(step === "all" && { particleCpu: Object.fromEntries(Object.entries(total.particles).map(([name, times]) => [name, quantiles(times)])) }) }));
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

for (const variant of variants) {
  const server = await createServer({
    configLoader: "runner",
    server: { host: "127.0.0.1", port: 0, watch: null },
    plugins: [{
      name: "effect-measurement",
      enforce: "pre",
      transform(source, id) {
        if (id.endsWith("/src/render/viewport/smokeFire.ts")) return { code: instrument(source), map: null };
        if (id.endsWith("/src/render/viewport/postPipeline.ts")) return { code: instrumentPost(source), map: null };
        if (variant === "sun" && id.endsWith("/src/render/textureTuning.json")) {
          const tuning = JSON.parse(source);
          tuning.crewwindow1 = { ...tuning.crewwindow1, skyBehind: true };
          return { code: JSON.stringify(tuning), map: null };
        }
      },
    }],
  });
  try {
    await server.listen();
    await measure(server.resolvedUrls.local[0], variant);
  } finally {
    await server.close();
  }
}
