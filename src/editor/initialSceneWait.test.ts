import assert from "node:assert/strict";
import { noteInitialSceneProgress, waitForInitialScene } from "./initialSceneWait";

async function main() {
  let releases = 0;
  const release = () => { releases++; };
  let resolve!: () => void;
  const load = new Promise<void>(done => { resolve = done; });
  waitForInitialScene(() => load, release);
  assert.equal(releases, 0);
  resolve();
  await load;
  assert.equal(releases, 1);

  const failure = Promise.reject(new Error("offline"));
  waitForInitialScene(() => failure, release);
  await failure.catch(() => {});
  assert.equal(releases, 2);

  let arriveLate!: () => void;
  const slow = new Promise<void>(done => { arriveLate = done; });
  await new Promise<void>(done => {
    waitForInitialScene(() => slow, () => { release(); done(); }, 0);
  });
  assert.equal(releases, 3);
  arriveLate();
  await slow;
  assert.equal(releases, 3);

  const cancelled = Promise.resolve();
  waitForInitialScene(() => cancelled, release, 0)();
  await cancelled;
  assert.equal(releases, 3);

  const first = Promise.resolve();
  let latest = first;
  waitForInitialScene(() => latest, release);
  let finishLatest!: () => void;
  latest = new Promise<void>(done => { finishLatest = done; });
  await first;
  assert.equal(releases, 3);
  finishLatest();
  await latest;
  assert.equal(releases, 4);

  // the wait restarts whenever something arrives, up to the limit
  const never = new Promise<void>(() => {});
  const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
  waitForInitialScene(() => never, release, 120, 5000);
  for (let i = 0; i < 4; i++) { await pause(50); noteInitialSceneProgress(); }
  assert.equal(releases, 4, "still arriving after the plain wait");
  await pause(250);
  assert.equal(releases, 5, "nothing arrived for a while");
  waitForInitialScene(() => never, release, 120, 200);
  for (let i = 0; i < 6; i++) { await pause(50); noteInitialSceneProgress(); }
  assert.equal(releases, 6, "the limit ends it even while things arrive");
}

void main();
