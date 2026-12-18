export const INITIAL_SCENE_WAIT_MS = 5000;

/** Release the build when the requests finish or the wait expires. The requests keep running. */
export function waitForInitialScene(currentWork: () => Promise<unknown>, release: () => void, timeout = INITIAL_SCENE_WAIT_MS) {
  let pending = true;
  const cancel = () => {
    pending = false;
    clearTimeout(timer);
  };
  const finish = () => {
    if (!pending) return;
    cancel();
    release();
  };
  const timer = setTimeout(finish, timeout);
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
