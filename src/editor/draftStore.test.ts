import assert from "node:assert/strict";
import { createDraftStore } from "./draftStore";

interface Draft { id: string; name: string }
function setup(rows: Draft[] = []) {
  const saved = new Map(rows.map(row => [row.id, row]));
  const state = { fail: false, changes: [] as string[], told: 0, saved };
  const check = async () => { if (state.fail) throw new Error("full"); };
  const store = createDraftStore<Draft>({
    db: {
      all: async () => { await check(); return [...saved.values()]; },
      put: async value => { await check(); saved.set((value as Draft).id, value as Draft); },
      del: async key => { await check(); saved.delete(key); },
    },
    keyOf: draft => draft.id,
    read: draft => typeof draft.name === "string" ? { ...draft, name: draft.name.trim() } : undefined,
    onChange: keys => { state.changes.push(...keys); },
  });
  store.subscribe(() => { state.told++; });
  return { store, state };
}
const names = (list: readonly Draft[]) => list.map(draft => `${draft.id}:${draft.name}`);

// loading: unusable rows are dropped, and what this page did meanwhile wins
{
  const { store, state } = setup([{ id: "a", name: " old " }, { id: "b", name: "b" }, { id: "bad" } as Draft, { id: "c", name: "c" }]);
  const loaded = store.load();
  await Promise.all([store.save({ id: "a", name: "new" }), store.discard("b"), loaded]);
  assert.deepEqual(names(store.get()), ["c:c", "a:new"]);
  assert.deepEqual([...state.saved.keys()], ["a", "bad", "c"]);
}
// a save replaces in place, is shown at once, and is taken back when it can't be stored
{
  const { store, state } = setup([{ id: "a", name: "a" }, { id: "b", name: "b" }]);
  await store.load();
  await store.save({ id: "a", name: "a2" });
  assert.deepEqual(names(store.get()), ["a:a2", "b:b"]);
  state.fail = true;
  const failed = store.save({ id: "a", name: "a3" });
  assert.equal(store.byKey("a")?.name, "a3");
  await assert.rejects(failed, /full/);
  assert.equal(store.byKey("a")?.name, "a2");
  await assert.rejects(store.discard("b"), /full/);
  assert.equal(store.byKey("b")?.name, "b");
  // a newer edit survives the older one's failure
  const first = store.save({ id: "a", name: "a4" });
  state.fail = false;
  state.fail = true;
  const second = store.save({ id: "a", name: "a5" });
  await assert.rejects(first);
  assert.equal(store.byKey("a")?.name, "a5");
  await assert.rejects(second);
  assert.ok(state.told > 0 && state.changes.includes("a"));
}
// a failed load can be tried again
{
  const { store, state } = setup([{ id: "a", name: "a" }]);
  state.fail = true;
  await assert.rejects(store.load(), /full/);
  state.fail = false;
  await store.load();
  assert.deepEqual(names(store.get()), ["a:a"]);
}
