import assert from "node:assert/strict";
import test from "node:test";
import { beginLoadTask, createSettledTrigger, loadBusy, loadTasks } from "./loadStatus";

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

test("a finished task is kept with its end time and no longer counts as busy", () => {
  const task = beginLoadTask("shared", "load.refs");
  assert.equal(loadBusy("shared"), true);
  task.end();
  assert.equal(loadBusy("shared"), false);
  assert.notEqual(loadTasks().at(-1)?.endedAt, undefined);
});

test("many requests make one rebuild, and only once shared loading is over", async () => {
  let runs = 0;
  const loading = beginLoadTask("shared", "load.refs");
  const rebuild = createSettledTrigger(() => runs++, 20, 5_000, 5);
  rebuild.trigger();
  rebuild.trigger();
  await sleep(60);
  assert.equal(runs, 0);
  loading.end();
  await sleep(40);
  assert.equal(runs, 1);
  assert.equal(loadBusy("rebuild"), false);
});

test("a load that never ends does not hold the rebuild forever", async () => {
  let runs = 0;
  const loading = beginLoadTask("shared", "load.refs");
  createSettledTrigger(() => runs++, 5, 30, 5).trigger();
  await sleep(80);
  assert.equal(runs, 1);
  loading.end();
});
