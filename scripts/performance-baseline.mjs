import { cpus, release, totalmem } from "node:os";
import { chromium } from "playwright-core";

const origin = process.argv[2] ?? "http://127.0.0.1:3184";
// (Ingame Kripta Level 1 and 3)
const CRYPT = "copy-33133162-7b23-4509-b7dc-781fa1be6042", CRYPT_BELOW = "kripta-ingame-kripta-level-3";
const scenarios = [
  ["fantasy", CRYPT],
  ["scifi", "deck1-medical"],
  ["scifi", "deck2-engineering"],
];
const requested = process.argv.slice(3);
const selected = scenarios.filter(([, map]) => !requested.length || requested.includes(map));
if (requested.some(map => !scenarios.some(([, id]) => id === map))) {
  throw new Error(`Unknown baseline map: ${requested.join(", ")}`);
}
const viewport = { width: 960, height: 640 };
const seed = "20261127";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
});
const rounded = n => Math.round(n * 10) / 10;
const quantile = (sorted, p) => rounded(sorted[Math.ceil(p * sorted.length) - 1]);
const ready = page => page.waitForFunction(() => window.__voidcrewBuild?.readyAt > 0, undefined, { timeout: 120_000 });
const heap = page => page.evaluate(() => performance.memory && Math.round(performance.memory.usedJSHeapSize / 2 ** 20));

async function sample(page) {
  const data = await page.evaluate(async () => {
    const report = window.__voidcrewBuild;
    const frameIntervals = [];
    await new Promise(resolve => {
      let previous;
      function frame(time) {
        if (previous !== undefined) frameIntervals.push(time - previous);
        previous = time;
        if (frameIntervals.length < 24) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
    const longTasks = window.__baselineLongTasks;
    const render = window.__voidcrewRenderInfo?.();
    return {
      report, frameIntervals, longTasks,
      calls: render?.calls, triangles: render?.triangles,
      resources: performance.getEntriesByType("resource").length,
    };
  });
  const intervals = data.frameIntervals.sort((a, b) => a - b);
  const startupTasks = data.longTasks?.filter(task => task[0] < data.report.readyAt);
  return {
    readyMs: data.report.readyAt, beforeSceneMs: data.report.startedAt, sceneMs: rounded(data.report.total),
    frameMs: [0.5, 0.95, 0.99].map(p => quantile(intervals, p)),
    startupLongTasks: startupTasks?.length,
    longestStartupTaskMs: startupTasks && rounded(Math.max(0, ...startupTasks.map(task => task[1]))),
    drawCalls: data.calls, triangles: data.triangles, resourceEntries: data.resources, jsHeapMiB: await heap(page),
    milestones: data.report.milestones,
  };
}

async function roundTrips(page) {
  await page.keyboard.press("Tab");
  const samples = [];
  const heaps = [await heap(page)];
  for (let i = 0; i < 20; i++) {
    const destination = i % 2 ? CRYPT : CRYPT_BELOW;
    const button = page.getByRole("button", { name: new RegExp(` – ${destination}$`), includeHidden: true });
    const previous = await page.evaluate(() => window.__voidcrewBuild.readyAt);
    const started = await button.evaluate(element => {
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      }
      const start = performance.now();
      element.click();
      return start;
    });
    await page.waitForFunction(({ previous, destination }) =>
      window.__voidcrewBuild?.newMap && window.__voidcrewBuild.readyAt > previous &&
      new URLSearchParams(location.search).get("map") === destination,
    { previous, destination }, { timeout: 90_000 });
    const elapsed = await page.evaluate(start => window.__voidcrewBuild.readyAt - start, started);
    samples.push({ destination, ms: rounded(elapsed) });
    if (i % 2) heaps.push(await heap(page));
  }
  return { samples, jsHeapMiB: heaps };
}

async function editTransactions(page) {
  const samples = await page.evaluate(async id => {
    const { applyEdit } = await import("/voidcrew/src/editor/mapStore.ts");
    const apply = (edit, key) => {
      const result = applyEdit(id, edit, key);
      if ("error" in result) throw new Error(result.error);
    };
    apply(file => {
      file.props = [...(file.props ?? []), { x: 2, y: 3, prop: "tree1", at: "center" }];
      file.lights = [{ x: 2, y: 3, color: "#ffc27a" }, ...(file.lights ?? [])];
      return file;
    }, "baseline setup");
    const times = {};
    const measure = (key, edit) => {
      times[key] = [];
      for (let i = 0; i < 45; i++) {
        const start = performance.now();
        apply(file => { edit(file, i); return file; }, key);
        if (i >= 5) times[key].push(performance.now() - start);
      }
    };
    measure("lightColor", (file, i) => { file.lights[0].color = i % 2 ? "#ffc27a" : "#ed7740"; });
    measure("propOffset", (file, i) => { file.props.at(-1).offset = [i % 2 ? .1 : .2, 0]; });
    return times;
  }, CRYPT);
  return Object.fromEntries(Object.entries(samples).map(([key, values]) => {
    values.sort((a, b) => a - b);
    return [key, { count: values.length, quantilesMs: [0.5, 0.95, 0.99].map(p => quantile(values, p)) }];
  }));
}

try {
  console.log(JSON.stringify({
    type: "environment", browser: browser.version(), viewport, seed, renderer: "SwiftShader",
    node: process.version, os: release(), cpu: cpus()[0]?.model, logicalCpus: cpus().length,
    ramGiB: rounded(totalmem() / 2 ** 30),
  }));
  for (const [world, map] of selected) {
    const context = await browser.newContext({ viewport, locale: "hu-HU", serviceWorkers: "block" });
    try {
      await context.addInitScript(() => {
        try {
          window.__baselineLongTasks = [];
          new PerformanceObserver(list => {
            for (const entry of list.getEntries()) window.__baselineLongTasks.push([entry.startTime, entry.duration]);
          }).observe({ type: "longtask", buffered: true });
        } catch { delete window.__baselineLongTasks; }
      });
      const page = await context.newPage();
      const url = new URL("/voidcrew/", origin);
      url.search = new URLSearchParams({ world, map, seed, play: "off", shared: "none", profile: "1" });
      await page.goto(url.href, { waitUntil: "commit", timeout: 120_000 });
      await ready(page);
      for (const state of ["cold-context", "warm-reload"]) {
        if (state === "warm-reload") {
          await page.reload({ waitUntil: "commit", timeout: 120_000 });
          await ready(page);
        }
        const row = { type: "startup", world, map, state, ...await sample(page) };
        console.log(JSON.stringify(row));
      }
      if (map === CRYPT) {
        try { console.log(JSON.stringify({ type: "round-trips", ...await roundTrips(page) })); }
        catch (error) { console.error(`Round trips failed: ${error.message}`); process.exitCode = 1; }
        console.log(JSON.stringify({ type: "edit-transactions", ...await editTransactions(page) }));
      }
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
