import assert from "node:assert/strict";

export function installSharedMapTimeline() {
  const timeline = window.__sharedMapTimeline = { builds: [], invalidations: [], frames: [], tasks: [], requests: [] };
  let ready;
  Object.defineProperty(window, "__voidcrewBuild", {
    configurable: true,
    get: () => ready,
    set: report => { ready = report; timeline.builds.push({ ready: report.readyAt }); },
  });
  new PerformanceObserver(list => {
    for (const { startTime, duration } of list.getEntries()) timeline.tasks.push([startTime, duration]);
  }).observe({ type: "longtask", buffered: true });
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (new URL(entry.name).origin !== location.origin) timeline.requests.push([entry.startTime, entry.responseEnd]);
    }
  }).observe({ type: "resource", buffered: true });
}

export function sharedMapTimelineOverlay(source, id) {
  if (!id.endsWith("/src/components/GameViewport.tsx")) return;
  const hooks = [
    ["const buildStart = performance.now();", "window.__sharedMapTimeline?.builds.push({ start: buildStart, textureVersion });"],
    [/onSharedPropsChanged\(\(?ids\)?\s*=>\s*\{/, 'window.__sharedMapTimeline?.invalidations.push({ at: performance.now(), source: "prop-event", count: ids.size });'],
    [/timer\s*=\s*setTimeout\(profTask\("sharedTextureRefresh",\s*\(\)\s*=>\s*setTextureVersion\(\(?v\)?\s*=>\s*v\s*\+\s*1\)\),\s*800\);/, 'window.__sharedMapTimeline?.invalidations.push({ at: performance.now(), source: "texture-event", count: ids.length });'],
  ];
  for (const [needle, note] of hooks) {
    assert.equal(source.split(needle).length, 2, `Expected one timeline hook: ${needle}`);
    source = source.replace(needle, match => match + "\n      " + note);
  }
  return { code: source, map: null };
}

export function summarizeSharedMapTimeline(data, from, to) {
  const gaps = [];
  for (let index = 1; index < data.frames.length; index++) {
    const start = data.frames[index - 1];
    const end = data.frames[index];
    if (end < from || end >= to) continue;
    gaps.push({ start, end, duration: end - start });
  }
  const overlapping = (start, end) => start < to && end >= from;
  const tasks = data.tasks.filter(([start, duration]) => overlapping(start, start + duration));
  const sorted = gaps.map(gap => gap.duration).sort((a, b) => a - b);
  const stalls = gaps.filter(gap => gap.duration >= 50);
  return {
    frames: gaps.length,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    stalls: stalls.length,
    tasks: tasks.length,
    maxTask: Math.max(0, ...tasks.map(([, duration]) => duration)),
    requests: data.requests.filter(([start, end]) => overlapping(start, end)).length,
    worst: stalls.sort((a, b) => b.duration - a.duration).slice(0, 3),
  };
}

export async function measureSharedMapTimeline(page) {
  const clock = () => page.evaluate(() => performance.now());
  const startup = await clock();
  await page.waitForTimeout(15000);
  const idle = await clock();
  await page.waitForTimeout(8000);
  const moving = await clock();
  const positions = [];
  for (const key of ["w", "e", "w", "s", "q", "s", "a", "d", "w", "s", "d", "a"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(550);
    positions.push(await page.evaluate(() => window.__voidcrewPos()));
  }
  const end = await clock();
  assert(new Set(positions.map(({ x, y }) => `${x},${y}`)).size > 1, "Expected movement during the shared map route");
  const data = await page.evaluate(() => window.__sharedMapTimeline);
  return {
    startup: summarizeSharedMapTimeline(data, startup, idle),
    idle: summarizeSharedMapTimeline(data, idle, moving),
    moving: summarizeSharedMapTimeline(data, moving, end),
    builds: data.builds, invalidations: data.invalidations, positions,
  };
}
