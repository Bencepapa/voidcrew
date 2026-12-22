import assert from "node:assert/strict";
import { createSharedTextureUpgradeBatch } from "./sharedTextureUpgradeBatch";

const published: string[] = [];
let notifications = 0;
const run = createSharedTextureUpgradeBatch(() => { notifications++; });
let resolveSlow!: (publish: () => boolean) => void;
const slow = run(() => new Promise(resolve => { resolveSlow = resolve; }));
const fast = run(async () => () => { published.push("fast"); return true; });
await fast;
assert.equal(published.length, 0);
assert.equal(notifications, 0);
await assert.rejects(run(async () => { throw new Error("download failed"); }), /download failed/);
await run(async () => () => false);
resolveSlow(() => { published.push("slow"); return true; });
await slow;
assert.equal(published.join(","), "fast,slow");
assert.equal(notifications, 1);

await run(async () => () => false);
assert.equal(notifications, 1);
await run(async () => () => { published.push("next"); return true; });
assert.equal(notifications, 2);

// idle() waits for the whole overlapping batch, after it is published, and never hangs on a failed job
await run.idle();
const order: string[] = [];
let resolveLast!: (publish: () => boolean) => void;
const last = run(() => new Promise(resolve => { resolveLast = resolve; }));
const failed = run(async () => { throw new Error("offline"); }).catch(() => { order.push("failed"); });
const idle = run.idle().then(() => { order.push("idle"); });
await failed;
assert.deepEqual(order, ["failed"]);
resolveLast(() => { order.push("published"); return true; });
await Promise.all([last, idle]);
assert.deepEqual(order, ["failed", "published", "idle"]);
