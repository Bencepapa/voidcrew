import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createServer, loadEnv } from "vite";
import { editorPerformanceFixture } from "./editor-performance-fixture.mjs";
import { actorPerformanceFixture, actorPerformanceOverlay } from "./actor-performance-fixture.mjs";
import { summarizeActorTimeline } from "./actor-performance-timeline.mjs";
import { fencePerformanceFixture } from "./fence-performance-fixture.mjs";
import { installSharedMapTimeline, measureSharedMapTimeline, sharedMapTimelineOverlay } from "./shared-map-timeline.mjs";
import { join } from "node:path";

// Overlay historical source in Vite so both variants share the fixture,
// dependencies and assets without altering the working tree.
assert(!["--grass-lod", "--smoke", "--snow", "--fire-smoke-lod"].includes(process.argv[2]),
  "This trial was removed from the game (see concept/performance-baseline.md)");
const matrixReuse = process.argv[2] === "--crate-matrices";
const combinedGrass = process.argv[2] === "--combined-fantasy";
const combinedCrates = process.argv[2] === "--combined-crates";
const crates = matrixReuse || combinedCrates || process.argv[2] === "--crates";
const earlyGrassLod = process.argv[2] === "--grass-lod";
const grass = combinedGrass || earlyGrassLod || process.argv[2] === "--grass";
const smoke = process.argv[2] === "--smoke";
const snow = process.argv[2] === "--snow";
const fireSplit = process.argv[2] === "--fire-split";
const fireFixed = process.argv[2] === "--fire-fixed";
const fireSmokeLod = process.argv[2] === "--fire-smoke-lod";
const fire = fireSplit || fireFixed || fireSmokeLod || process.argv[2] === "--fire";
const npcTimeline = process.argv[2] === "--npc-timeline";
const npc = npcTimeline || process.argv[2] === "--npc";
const sharedTimeline = process.argv[2] === "--shared-timeline";
const fences = sharedTimeline || process.argv[2] === "--fences";
const fenceMapPath = fences ? process.argv[3] : undefined;
assert(!sharedTimeline || fenceMapPath, "Expected a Fantasy map JSON for --shared-timeline");
const fenceReflections = sharedTimeline ? process.argv[4] ?? "off" : "off";
assert(["off", "cubemap", "hybrid"].includes(fenceReflections), "Expected off, cubemap, or hybrid");
const fenceMap = fences ? fenceMapPath ? JSON.parse(readFileSync(fenceMapPath, "utf8")) : fencePerformanceFixture() : undefined;
const sharedStoreOrigin = fenceMapPath ? new URL(loadEnv("development", process.cwd()).VITE_SUPABASE_URL).origin : undefined;
const propTrial = crates || grass || smoke || snow || fire || npc || fences;
const revision = fences ? "770be00^" : propTrial ? "HEAD" : process.argv[2] ?? "60141d3";
assert(propTrial || /^[0-9a-f]{7,40}$/i.test(revision), "Expected a baseline hash or a named performance scenario");
const baseline = execFileSync("git", ["rev-parse", "--verify", revision], { encoding: "utf8" }).trim();
const changed = execFileSync("git", ["diff", "--name-only", baseline, "HEAD"], { encoding: "utf8" }).trim().split(/\r?\n/)
  .filter(file => fences ? ["src/render/viewport/fenceMarkers.ts", "src/render/viewport/propScene.ts"].includes(file)
    : file.startsWith("src/") && !file.endsWith(".test.ts"));
const historical = new Map();
for (const file of changed) {
  if (execFileSync("git", ["ls-tree", "--name-only", baseline, "--", file], { encoding: "utf8" }).trim()) {
    historical.set(file, execFileSync("git", ["show", `${baseline}:${file}`], { encoding: "utf8" }));
  }
}

const world = grass || snow || fire || npc || fences ? "fantasy" : "scifi";
const map = smoke ? "deck2-engineering" : world === "fantasy" ? "grass-instancing-test" : crates ? "instancing-test" : "reflectiontest-room1";
const fixture = { ...editorPerformanceFixture(48), lightGridDensity: 3 };
const combined = combinedGrass || combinedCrates;
const grassFixture = earlyGrassLod || snow || fire || combinedGrass ? {
  ...JSON.parse(readFileSync("src/maps/fantasy/grass-instancing-test.json", "utf8")),
  start: { x: 16, y: 20, facing: "N" },
  showTitle: false,
  textures: { wall: "fantasywall1", floor: "fantasyfloor1", ceiling: "sky" },
  render: { ambientIntensity: 1.3, skyDomeIntensity: 2, bobEnabled: false, reliefMode: "smooth" },
  ...(snow || combinedGrass ? { weather: { type: "snow", intensity: 2, wind: [0, 0], snowCover: 0.4 } } : {}),
  ...(combinedGrass ? {
    smokes: Array.from({ length: 48 }, (_, i) => ({
      x: 10 + i % 12, y: 8 + Math.floor(i / 12) * 3, pos: [0, 0.15, 0],
      fire: i % 2 === 0, density: 0.23, size: 1.5,
    })),
  } : {}),
  ...(fire ? {
    name: "Dense fire benchmark",
    start: { x: 5, y: 10, facing: "N" },
    layout: ["W".repeat(12), ...Array(10).fill("W..........W"), "W".repeat(12)],
    props: [],
    // Six flames per source fill the stock 600-puff budget evenly.
    smokes: Array.from({ length: 100 }, (_, index) => ({
      x: index % 10 + 1, y: Math.floor(index / 10) + 1, pos: [0, 0.15, 0],
      fire: true, density: 0.23, size: 1.5,
    })),
  } : {}),
} : undefined;
const engineering = smoke ? JSON.parse(readFileSync("src/maps/scifi/deck2-engineering.json", "utf8")) : undefined;
const smokeFixture = engineering && {
  ...engineering, start: { x: 3, y: 1, facing: "E" }, showTitle: false,
  smokes: engineering.smokes.map(({ chance, ...emitter }) => emitter),
};
const round = value => Math.round(value * 100) / 100;
const quantiles = values => {
  const sorted = values.toSorted((a, b) => a - b);
  return [0.5, 0.95].map(q => round(sorted[Math.ceil(q * sorted.length) - 1]));
};

function walkProbe() {
  const original = window.requestAnimationFrame;
  window.requestAnimationFrame = callback => original.call(window, time => {
    if (callback.name === "animate") window.__sharedMapTimeline?.frames.push(performance.now());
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
      const end = performance.now();
      window.__actorPerf?.timeline?.push({ time, start, end });
      run.cpu.push(end - start);
      if (query) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        run.pending.push(query);
      }
      if (run.last !== undefined) run.frames.push(time - run.last);
      run.last = time;
    }
  });
}

async function measureActors(page, route, actorCount, variant) {
  const active = variant === "after";
  const readActors = () => window.__voidcrewActors().map(({ id, dormant, moveStart }) => ({ id, dormant, moveStart }));
  const start = await page.evaluate(readActors);
  assert.equal(start.length, actorCount);
  assert.equal(start.filter(actor => actor.dormant).length, active ? 0 : actorCount);
  const position = await page.evaluate(() => window.__voidcrewPos());
  const reset = () => page.evaluate(timeline => {
    window.__actorPerf = {
      tick: [], visual: [], navigationChecks: 0, navigationMs: 0,
      ...(timeline && { timeline: [], ticks: [], commits: [], publications: [] }),
    };
    const { gl, pending } = window.__walk;
    pending.forEach(query => gl.deleteQuery(query));
    Object.assign(window.__walk, { pending: [], frames: [], cpu: [], gpu: [], last: undefined });
  }, npcTimeline);
  const collect = () => page.evaluate(() => ({
    ...window.__actorPerf, frames: window.__walk.frames, gpu: window.__walk.gpu,
  }));
  const summarize = ({ tick, visual, navigationChecks, navigationMs, frames, gpu, ...timeline }) => {
    assert(tick.length >= 20 && visual.length >= 30 && gpu.length >= 30, "Expected actor and GPU samples");
    assert(active ? navigationChecks > 0 : navigationChecks === 0, "Expected the selected navigation workload");
    return { ticks: tick.length, tick: quantiles(tick), visual: quantiles(visual),
      navigationChecks, navigationMs: round(navigationMs), frame: quantiles(frames), gpu: quantiles(gpu),
      ...(npcTimeline && { timeline: summarizeActorTimeline(timeline) }) };
  };
  await reset();
  await page.waitForTimeout(npcTimeline ? 8000 : 4000);
  const stationary = summarize(await collect());
  await reset();
  for (const key of route) {
    await page.keyboard.press(key);
    await page.waitForTimeout(240);
  }
  const moving = summarize(await collect());
  const end = await page.evaluate(readActors);
  const moved = end.filter(actor => actor.moveStart > start.find(initial => initial.id === actor.id)?.moveStart).length;
  const endPosition = await page.evaluate(() => window.__voidcrewPos());
  assert.equal(endPosition.x, position.x);
  assert.equal(endPosition.y, position.y - 2, "Noclip route must complete in both variants");
  assert(active ? moved >= actorCount / 2 : moved === 0, "Expected the selected actor movement workload");
  return { moved, stationary, moving };
}

async function measureFences(page) {
  const build = await page.evaluate(() => window.__voidcrewBuild);
  const windows = [];
  for (const seconds of [0, 5, 10]) {
    await page.waitForTimeout(5000);
    const sample = await page.evaluate(() => {
      const { frames, cpu, gpu } = window.__walk;
      const geometries = new Set();
      for (const root of window.__voidcrewScene.children) {
        if (root.userData.prop) root.traverse(child => { if (child.geometry) geometries.add(child.geometry); });
      }
      return {
        frames: frames.length, cpu: cpu.length, gpu: gpu.length, geometries: geometries.size,
        boundsTrees: [...geometries].filter(geometry => geometry.boundsTree).length,
        propRoots: window.__voidcrewScene.children.filter(root => root.userData.prop).length,
        heapMb: performance.memory?.usedJSHeapSize / 2 ** 20,
        contextLost: window.__walk.gl.isContextLost(),
      };
    });
    const previous = windows.at(-1) ?? { frames: 0, cpu: 0, gpu: 0 };
    const durations = await page.evaluate(({ previous, sample }) => ({
      frame: window.__walk.frames.slice(previous.frames, sample.frames),
      cpu: window.__walk.cpu.slice(previous.cpu, sample.cpu),
      gpu: window.__walk.gpu.slice(previous.gpu, sample.gpu),
    }), { previous, sample });
    windows.push({ seconds, ...sample, frameMs: quantiles(durations.frame), cpuMs: quantiles(durations.cpu), gpuMs: quantiles(durations.gpu) });
  }
  return { build, windows };
}

async function walk(origin, variant, run, actorCount) {
  const browser = await chromium.launch({ channel: "chrome", headless: false });
  try {
    const particles = smoke || snow || fire;
    const fullViewport = particles || npc || combined;
    const context = await browser.newContext({
      viewport: fences ? { width: 360, height: 800 } : fullViewport ? { width: 1280, height: 800 } : { width: 800, height: 560 },
      ...(fences && { deviceScaleFactor: 2, isMobile: true, hasTouch: true }),
      serviceWorkers: "block",
    });
    await context.addInitScript(walkProbe);
    if (sharedTimeline) await context.addInitScript(installSharedMapTimeline);
    await context.addInitScript(({ earlyLod, smokeTrial, fenceTrial, reflectionMode }) => {
      if (smokeTrial || fenceTrial) {
        let state = 12531;
        Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
      }
      localStorage.setItem("voidcrew.graphics", JSON.stringify({
        particleQuality: smokeTrial ? 1 : fenceTrial ? 0.25 : 0, wallDetail: earlyLod ? 32 : 16,
        pixelRatioCap: smokeTrial ? 1.5 : earlyLod || fenceTrial ? 1 : 0.5, particleEvery: smokeTrial ? 1 : 3,
        viewDistanceCap: smokeTrial ? 9 : 5, lodScale: 1, antialias: 0, lightPool: 2, normalMaps: fenceTrial ? 0 : 1, reflectionMode,
      }));
    }, { earlyLod: earlyGrassLod, smokeTrial: fullViewport, fenceTrial: fences, reflectionMode: fenceReflections });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(origin).origin) return url.origin === sharedStoreOrigin ? route.continue() : route.abort();
      const fixturePath = `/${world}/${map}.json`;
      if (combinedCrates || (propTrial && !earlyGrassLod && !fullViewport && !fences) || !url.pathname.endsWith(fixturePath)) return route.continue();
      const level = npc ? actorPerformanceFixture(actorCount, variant === "after") : fenceMap ?? smokeFixture ?? grassFixture ?? fixture;
      const value = url.searchParams.has("raw") ? JSON.stringify(level) : level;
      return route.fulfill({ contentType: "application/javascript", body: `export default ${JSON.stringify(value)};` });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const url = new URL(`/voidcrew/?world=${world}&map=${map}&play=off&shared=none&reflectionTest=0`, origin);
    if (fenceMapPath) url.searchParams.set("shared", "off");
    if (combined && variant === "after") {
      for (const key of ["crateInstances", "grassInstances", "earlyGrassLod", "smokeDistanceLod", "fireSmokeDistanceLod", "snowDistanceLod"]) {
        url.searchParams.set(key, "1");
      }
    }
    if (fenceReflections !== "off") url.searchParams.set("roomCaptureHeight", "eye");
    if (npc) {
      url.searchParams.set("play", "on");
      url.searchParams.set("seed", "12531");
    }
    if (particles) {
      url.searchParams.set("seed", "12531");
      if (variant === "after" && !fire) url.searchParams.set(smoke ? "smokeDistanceLod" : "snowDistanceLod", "1");
      if (variant === "after" && fireSmokeLod) url.searchParams.set("fireSmokeDistanceLod", "1");
    }
    if (grass && variant === "after") url.searchParams.set(earlyGrassLod ? "earlyGrassLod" : "grassInstances", "1");
    if (crates && variant === "after") url.searchParams.set("crateInstances", "1");
    if (matrixReuse && variant === "before") url.searchParams.set("crateInstances", "always-upload");
    await page.goto(url.href, { waitUntil: "commit" });
    await page.waitForFunction(() => window.__voidcrewBuild?.readyAt > 0, undefined, { timeout: 150_000 });
    if (!fences) await page.waitForTimeout(1_500);
    const shots = fire ? process.env.VOID_FIRE_SHOTS : snow ? process.env.VOID_SNOW_SHOTS : smoke ? process.env.VOID_SMOKE_SHOTS : earlyGrassLod && process.env.VOID_GRASS_SHOTS;
    const shotName = fireSmokeLod ? "fire-smoke-lod" : fire ? "fire-cost" : snow ? "snow-lod" : smoke ? "smoke-lod" : "grass-lod";
    if (shots) await page.screenshot({ path: join(shots, `${shotName}-${run}-start.png`) });
    const startDraw = propTrial ? await page.evaluate(() => window.__voidcrewRenderInfo()) : undefined;
    await page.evaluate(() => {
      const gl = document.querySelector("canvas").getContext("webgl2");
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      window.__walk = { gl, ext, pending: [], frames: [], cpu: [], gpu: [] };
    });
    const route = npc || fire ? [...Array(8).fill("w"), ...Array(6).fill("s")]
      : smoke ? [...Array(5).fill("w"), ...Array(5).fill("s")]
      : propTrial ? Array(14).fill("w") : ["w", "w", "w", "e", "w", "w", "e", "w", "w", "w", "e", "w", "w", "e"];
    const actorTrial = npc ? await measureActors(page, route, actorCount, variant) : undefined;
    const fenceTrial = sharedTimeline ? await measureSharedMapTimeline(page) : fences ? await measureFences(page) : undefined;
    for (const key of npc || (fences && fenceMapPath) ? [] : route) {
      await page.keyboard.press(key);
      await page.waitForTimeout(240);
    }
    if (earlyGrassLod || particles) await page.waitForTimeout(450);
    const result = await page.evaluate(() => {
      const { frames, cpu, gpu, gl, pending } = window.__walk;
      delete window.__walk;
      pending.forEach(query => gl.deleteQuery(query));
      const group = window.__voidcrewScene;
      return { frames, cpu, gpu, renderer: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL),
        canvas: [gl.drawingBufferWidth, gl.drawingBufferHeight], objects: group.children.length };
    });
    assert.deepEqual(errors, []);
    if (!fences) assert(result.frames.length >= 30 && result.gpu.length >= 30, "Expected at least 30 frame and GPU samples");
    assert(!/swiftshader|software|warp|basic render|llvmpipe/i.test(result.renderer));
    const endDraw = propTrial ? await page.evaluate(() => window.__voidcrewRenderInfo()) : undefined;
    if (shots) await page.screenshot({ path: join(shots, `${shotName}-${run}-end.png`) });
    const grassDistances = earlyGrassLod ? await page.evaluate(() => {
      const distances = new Set();
      window.__voidcrewScene.traverse(object => {
        if (object.userData.foliageMesh && object.isLOD) {
          for (const level of object.levels) distances.add(level.distance);
        }
      });
      return [...distances].sort((a, b) => a - b);
    }) : undefined;
    const fixed = [];
    if (fireFixed || fireSmokeLod) for (const layer of fireSmokeLod ? ["both", "both"] : ["none", "flames", "smoke", "both", "both", "smoke", "flames", "none"]) {
      await page.evaluate(async layer => {
        window.__fireDrawLayer = layer;
        const gl = document.querySelector("canvas").getContext("webgl2");
        const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
        await new Promise(resolve => setTimeout(resolve, 350));
        window.__walk = { gl, ext, pending: [], frames: [], cpu: [], gpu: [] };
      }, layer);
      await page.waitForFunction(() => window.__walk.gpu.length >= 45, undefined, { timeout: 20_000 });
      const samples = await page.evaluate(() => {
        const { gl, gpu, pending } = window.__walk;
        delete window.__walk;
        pending.forEach(query => gl.deleteQuery(query));
        return gpu;
      });
      fixed.push({ layer, count: samples.length, gpu: quantiles(samples) });
    }
    return { count: result.frames.length, frame: quantiles(result.frames), cpu: quantiles(result.cpu),
      gpu: quantiles(result.gpu), renderer: result.renderer, browser: browser.version(), canvas: result.canvas, objects: result.objects,
      startDraw, endDraw, grassDistances, actorTrial, fenceTrial, ...(fireFixed || fireSmokeLod ? { fixed } : {}) };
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

const variants = sharedTimeline ? ["after"] : fireFixed ? ["fixed"] : fireSplit ? ["flames", "smoke", "smoke", "flames"] : ["before", "after", "after", "before"];
const cases = (npcTimeline ? [80] : npc ? [8, 80] : [undefined]).flatMap(actorCount => variants.map(variant => ({ actorCount, variant })));
for (const [index, { actorCount, variant }] of cases.entries()) {
  const server = await createServer({
    configLoader: "runner",
    server: { host: "127.0.0.1", port: 0, watch: null },
    plugins: [{
      name: "viewport-ab-baseline",
      enforce: "pre",
      transform(source, id) {
        if (sharedTimeline) return sharedMapTimelineOverlay(source, id);
        if (npc) return actorPerformanceOverlay(source, id, npcTimeline);
        if (fire && !fireSmokeLod && variant !== "before" && id.endsWith("/src/render/viewport/smokeFire.ts")) {
          const update = "fire.update(pdt, camera, cells, s.ambientIntensity, s.smokeStyle, smokePhysics);";
          assert(source.includes(update), "Fire drawing hook moved");
          const hide = fireFixed ? `const layer = (window as Window & { __fireDrawLayer?: string }).__fireDrawLayer ?? "both";
      fire.mesh.visible = layer === "both" || layer === "flames";
      smoke.mesh.visible = layer === "both" || layer === "smoke";`
            : variant === "flames" ? "smoke.mesh.visible = false;"
            : variant === "smoke" ? "fire.mesh.visible = false;" : "fire.mesh.visible = smoke.mesh.visible = false;";
          return { code: source.replace(update, update + "\n      " + hide), map: null };
        }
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
    console.log(JSON.stringify({ run: index + 1, variant, actorCount, scenario: npc ? "npc" : fences ? "fences" : "walk", ...(await walk(origin, variant, index + 1, actorCount)) }));
    if (!propTrial) console.log(JSON.stringify({ run: index + 1, variant, scenario: "edits", results: await edits(origin) }));
  } finally {
    await server.close();
  }
}
