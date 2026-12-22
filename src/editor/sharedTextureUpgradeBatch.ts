// Derived maps from overlapping jobs become visible in a single registry update.
export function createSharedTextureUpgradeBatch(onPublish: () => void) {
  let pending = 0;
  let ready: (() => boolean)[] = [];
  let waiting: (() => void)[] = [];

  const run = async (prepare: () => Promise<(() => boolean) | undefined>) => {
    pending++;
    try {
      const publish = await prepare();
      if (publish) ready.push(publish);
    } finally {
      if (--pending === 0) {
        const batch = ready;
        const idle = waiting;
        ready = [];
        waiting = [];
        try {
          let changed = false;
          for (const publish of batch) if (publish()) changed = true;
          if (changed) onPublish();
        } finally {
          for (const resolve of idle) resolve();
        }
      }
    }
  };
  /** Resolves once no job is running and what they made is published. */
  const idle = () => pending === 0 ? Promise.resolve() : new Promise<void>(resolve => { waiting.push(resolve); });
  return Object.assign(run, { idle });
}
