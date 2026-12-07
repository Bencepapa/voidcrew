import assert from "node:assert/strict";
import { register } from "node:module";
import { attachmentContext } from "./mapEnvironment";
import type { AttachmentEntry, AttachmentState } from "./attachmentState";

// variation imports the prop registry, which loads Vite asset glob imports.
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { attachmentKey, initialAttachment, pick, tickAttachments } = await import("./attachmentState");
const { roll } = await import("./variation");

const day = attachmentContext({}, new Set());
const night = { ...day, time: "night" } as const;
const key = attachmentKey("42|forest", 9, "berry");
assert.equal(key, "42|forest|att 9:berry");
const entry: AttachmentEntry = {
  att: { id: "berry", anchor: { u: 0.5, v: 0.5 }, pickup: "berry", respawn: { min: 1, max: 1 } },
};
const random = { att: { ...entry.att, chance: { base: 0.5 }, respawn: undefined }, chanceMul: 0.5 };
assert.deepEqual(initialAttachment(key, random, 0, day), { present: roll(key + "#0") < 0.25, cycle: 0 });
assert.deepEqual(initialAttachment(key, random, 0, day), initialAttachment(key, random, 10, night));

function stateFor(entry: AttachmentEntry): AttachmentState {
  return { entries: new Map([[key, entry]]), records: new Map([[key, initialAttachment(key, entry, 0, day)]]) };
}

const timed = stateFor({ att: { ...entry.att, respawn: { min: 1, max: 3 } } });
assert.equal(pick(timed, key, 100), true);
assert.equal(pick(timed, key, 200), false);
const due = 100 + (1 + 2 * roll(key + "#t0")) * 60_000;
assert.deepEqual(timed.records.get(key), { present: false, cycle: 0, pickedAt: 100, nextAt: due });
tickAttachments(timed, due - 1, day);
assert.equal(timed.records.get(key)?.present, false);
tickAttachments(timed, due, day);
assert.deepEqual(timed.records.get(key), { present: true, cycle: 1, pickedAt: 100 });

const seasonal = stateFor({
  att: { ...entry.att, chance: { base: 1, mods: [{ when: "day", mul: 0 }] } },
});
assert.deepEqual(seasonal.records.get(key), { present: false, cycle: 0, nextAt: 60_000 });
tickAttachments(seasonal, 500_000, day);
assert.deepEqual(seasonal.records.get(key), { present: false, cycle: 1, nextAt: 120_000 });
tickAttachments(seasonal, 500_000, night);
assert.deepEqual(seasonal.records.get(key), { present: true, cycle: 2 });

const zeroDelay = stateFor({ att: { ...entry.att, chance: { base: 0 }, respawn: { min: 0, max: 0 } } });
tickAttachments(zeroDelay, 500_000, day);
assert.deepEqual(zeroDelay.records.get(key), { present: false, cycle: 1, nextAt: 0 });

const decoration = stateFor({ att: { ...entry.att, pickup: null, chance: seasonal.entries.get(key)?.att.chance } });
assert.equal(pick(decoration, key, 100), false);
tickAttachments(decoration, 500_000, night);
assert.deepEqual(decoration.records.get(key), { present: false, cycle: 0 });

const singleUse = stateFor({ att: { ...entry.att, respawn: undefined } });
assert.equal(pick(singleUse, key, 100), true);
tickAttachments(singleUse, 500_000, day);
assert.deepEqual(singleUse.records.get(key), { present: false, cycle: 0, pickedAt: 100 });
