// How long the first build of a map waits for the shared content it uses. Building without it costs a second full build
// when it arrives, so the wait goes on while something keeps arriving, and ends when nothing did for a while.
export const INITIAL_SCENE_WAIT_MS = 5000;
export const INITIAL_SCENE_MAX_MS = 15_000;

const progress = new Set<() => void>();
/** Something the first build may be waiting for has arrived (a file downloaded, a map made). */
export function noteInitialSceneProgress() {
  for (const listener of progress) listener();
}

/**
 * Release the build when the requests finish, when nothing arrived for `timeout` ms, or after `max` ms anyway.
 * The requests keep running.
 */
export function waitForInitialScene(currentWork: () => Promise<unknown>, release: () => void, timeout = INITIAL_SCENE_WAIT_MS, max = INITIAL_SCENE_MAX_MS) {
  let pending = true;
  let timer: ReturnType<typeof setTimeout>;
  const cancel = () => {
    pending = false;
    clearTimeout(timer);
    clearTimeout(limit);
    progress.delete(extend);
  };
  const finish = () => {
    if (!pending) return;
    cancel();
    release();
  };
  const extend = () => {
    clearTimeout(timer);
    timer = setTimeout(finish, timeout);
  };
  const limit = setTimeout(finish, Math.max(timeout, max));
  extend();
  progress.add(extend);
  const watch = (work: Promise<unknown>) => {
    const settled = () => {
      if (!pending) return;
      const latest = currentWork();
      if (latest === work) finish();
      else watch(latest);
    };
    void work.then(settled, settled);
  };
  watch(currentWork());
  return cancel;
}

/** Counts every finished download from `origin` as progress. Returns the stop function. */
export function watchDownloads(origin: string) {
  if (typeof PerformanceObserver === "undefined") return () => {};
  const observer = new PerformanceObserver(list => {
    if (list.getEntries().some(entry => entry.name.startsWith(origin))) noteInitialSceneProgress();
  });
  try { observer.observe({ type: "resource" }); } catch { /* not supported: the plain wait applies */ }
  return () => observer.disconnect();
}
