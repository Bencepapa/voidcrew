// Object URLs of the drafts' files the scene shows: one per Blob, freed a while after no draft holds it.
const RELEASE_MS = 15_000;

export function createDraftUrls() {
  const urls = new Map<Blob, string>();
  const held = new Map<string, Set<Blob>>();
  const of = (blob: Blob) => {
    let url = urls.get(blob);
    if (!url) urls.set(blob, url = URL.createObjectURL(blob));
    return url;
  };
  // (later: a scene or a preview may still be reading it)
  const free = (blobs: Iterable<Blob>) => setTimeout(() => {
    for (const blob of blobs) {
      const url = urls.get(blob);
      if (!url || [...held.values()].some(set => set.has(blob))) continue;
      URL.revokeObjectURL(url);
      urls.delete(blob);
    }
  }, RELEASE_MS);
  return {
    of,
    /** What this draft shows now, by role; the files it had before are let go. */
    set<K extends string>(id: string, files: Partial<Record<K, Blob | null>>): Partial<Record<K, string>> {
      const before = held.get(id) ?? new Set();
      const now = new Set(Object.values<Blob | null | undefined>(files).filter(blob => !!blob));
      held.set(id, now);
      free([...before].filter(blob => !now.has(blob)));
      return Object.fromEntries(Object.entries<Blob | null | undefined>(files).flatMap(([role, blob]) => blob ? [[role, of(blob)]] : [])) as Partial<Record<K, string>>;
    },
    release(id: string) {
      const before = held.get(id);
      held.delete(id);
      if (before) free(before);
    },
  };
}
