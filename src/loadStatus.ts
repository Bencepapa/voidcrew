// What is being loaded or built right now, for the loading screen and the
// small status lines of an editor or dev session (see LoadStatusList). Pure:
// labels are i18n keys, translated where they are shown.

import type { Key } from "./i18n";

export type LoadGroup = "shared" | "build" | "rebuild";
export interface LoadTask {
  id: number;
  group: LoadGroup;
  key: Key;
  values?: Record<string, string | number>;
  startedAt: number;
  endedAt?: number;
}

const KEPT_DONE = 6;
let nextId = 1;
let tasks: readonly LoadTask[] = [];
const listeners = new Set<() => void>();
// (listeners are told later and once for a burst: a build reports progress for each of its hundreds of
// textures, some while React is committing, which would nest updates past its limit)
let telling = false;
const emit = (next: readonly LoadTask[]) => {
  tasks = next;
  if (telling || !listeners.size) return;
  telling = true;
  setTimeout(() => {
    telling = false;
    for (const listener of listeners) listener();
  }, 100);
};

export const subscribeLoadTasks = (listener: () => void) => {
  listeners.add(listener);
  // (whatever changed between the render and this subscription)
  setTimeout(listener, 0);
  return () => void listeners.delete(listener);
};
export const loadTasks = () => tasks;
export const loadBusy = (group?: LoadGroup) => tasks.some(task => task.endedAt === undefined && (!group || task.group === group));

export function beginLoadTask(group: LoadGroup, key: Key, values?: LoadTask["values"]) {
  const id = nextId++;
  emit([...tasks, { id, group, key, values, startedAt: performance.now() }]);
  const change = (patch: Partial<LoadTask>) => tasks.map(task => task.id === id ? { ...task, ...patch } : task);
  return {
    update(nextKey: Key, nextValues?: LoadTask["values"]) {
      if (tasks.some(task => task.id === id && task.endedAt === undefined)) emit(change({ key: nextKey, values: nextValues }));
    },
    end() {
      if (!tasks.some(task => task.id === id && task.endedAt === undefined)) return;
      const next = change({ endedAt: performance.now() });
      const dropped = new Set(next.filter(task => task.endedAt !== undefined).slice(0, -KEPT_DONE).map(task => task.id));
      emit(next.filter(task => !dropped.has(task.id)));
    },
  };
}

/**
 * A rebuild asked for by arriving shared content: run once, after the requests
 * have been quiet for `quietMs` and nothing shared is still loading (or after
 * `maxMs` anyway; quiet longer than the pause before the background load starts), so that each list that comes in does not rebuild the scene.
 */
export function createSettledTrigger(run: () => void, quietMs = 2500, maxMs = 90_000, pollMs = 200) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let task: ReturnType<typeof beginLoadTask> | undefined;
  let first = 0;
  let last = 0;
  const cancel = () => {
    const wasPending = timer !== undefined;
    clearInterval(timer);
    timer = undefined;
    task?.end();
    task = undefined;
    return wasPending;
  };
  const trigger = () => {
    last = performance.now();
    if (timer !== undefined) return;
    first = last;
    task = beginLoadTask("rebuild", "load.rebuildWait");
    timer = setInterval(() => {
      const now = performance.now();
      // (quiet is counted from the end of the last load or build too: the background load starts after the scene)
      if (loadBusy("shared") || loadBusy("build")) last = now;
      if (now - first < maxMs && now - last < quietMs) return;
      cancel();
      run();
    }, pollMs);
  };
  return { trigger, cancel };
}
