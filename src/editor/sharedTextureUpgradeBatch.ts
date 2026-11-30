// Derived maps from overlapping jobs become visible in a single registry update.
export function createSharedTextureUpgradeBatch(onPublish: () => void) {
  let pending = 0;
  let ready: (() => boolean)[] = [];

  return async (prepare: () => Promise<(() => boolean) | undefined>) => {
    pending++;
    try {
      const publish = await prepare();
      if (publish) ready.push(publish);
    } finally {
      if (--pending === 0) {
        const batch = ready;
        ready = [];
        let changed = false;
        for (const publish of batch) if (publish()) changed = true;
        if (changed) onPublish();
      }
    }
  };
}
