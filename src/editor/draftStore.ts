// The one store behind the Asset Manager's local drafts (textures, pictures, NPCs, sounds): a list in memory over an
// IndexedDB store. Every kind saves, discards, loads and fails the same way; what a draft holds is its own module's.
//
// Pure: the database is handed in (see idb.ts), so the rules are tested without a browser.

export interface DraftDatabase {
  all: () => Promise<unknown[]>;
  put: (value: unknown) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
}

export interface DraftStoreOptions<T> {
  db: DraftDatabase;
  /** The draft's key: what its IndexedDB store is keyed by. */
  keyOf: (draft: T) => string;
  /** A saved or handed in draft made whole (an old one misses fields); undefined drops it. */
  read?: (raw: T) => T | undefined;
  sort?: (a: T, b: T) => number;
  /** The drafts that were added, changed or removed, before the listeners hear of it. */
  onChange?: (keys: readonly string[]) => void;
}

export function createDraftStore<T extends object>({ db, keyOf, read = draft => draft, sort, onChange }: DraftStoreOptions<T>) {
  let drafts: readonly T[] = [];
  let loading: Promise<void> | undefined;
  // saved or discarded in this page: an answer of the first load is older than that
  const touched = new Set<string>();
  const listeners = new Set<() => void>();
  const get = () => drafts;
  const byKey = (key: string) => drafts.find(draft => keyOf(draft) === key);

  function set(next: readonly T[], keys: readonly string[]) {
    drafts = next;
    onChange?.(keys);
    for (const listener of listeners) listener();
  }
  const replaced = (key: string, draft: T | undefined) => {
    if (!draft) return drafts.filter(row => keyOf(row) !== key);
    return byKey(key) ? drafts.map(row => keyOf(row) === key ? draft : row) : [...drafts, draft];
  };

  // writes are serialised so a quick series of edits lands in order
  let chain: Promise<unknown> = Promise.resolve();
  function persist(work: () => Promise<unknown>) {
    const next = chain.then(work, work);
    chain = next.catch(() => {});
    return next;
  }

  /** Reads the saved drafts once. A failed read rejects and is tried again by the next call; saving works without it. */
  function load(): Promise<void> {
    loading ??= db.all().then(rows => {
      const saved = rows.flatMap(row => read(row as T) ?? []).filter(draft => !touched.has(keyOf(draft)));
      if (sort) saved.sort(sort);
      set([...saved, ...drafts], saved.map(keyOf));
    }).catch(error => {
      loading = undefined;
      throw error;
    });
    return loading;
  }

  /** Shows the draft at once. When the browser can't store it the old one is put back and the error thrown. */
  async function save(draft: T): Promise<T> {
    const next = read(draft);
    if (!next) throw new Error("Invalid draft");
    const key = keyOf(next);
    const previous = byKey(key);
    touched.add(key);
    set(replaced(key, next), [key]);
    try { await persist(() => db.put(next)); }
    catch (error) {
      // (a newer edit of the same draft stays; only this failed one is taken back)
      if (byKey(key) === next) set(replaced(key, previous), [key]);
      throw error;
    }
    return next;
  }

  async function discard(key: string): Promise<void> {
    const previous = byKey(key);
    touched.add(key);
    if (previous) set(replaced(key, undefined), [key]);
    try { await persist(() => db.del(key)); }
    catch (error) {
      if (previous && !byKey(key)) set([...drafts, previous], [key]);
      throw error;
    }
  }

  return {
    get, byKey, load, save, discard,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
