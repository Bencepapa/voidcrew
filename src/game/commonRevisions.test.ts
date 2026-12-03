// Run: npx tsx src/game/commonRevisions.test.ts
import assert from "node:assert/strict";
import {
  commonDraftChanged, commonFile, commonLedgerKey, commonRevisionWins, readCommonRevision, useWorldStory,
} from "./commonRevisions";

const entry = (hash: string, changedAt: string, extra: object = {}) => ({ hash, changedAt, ...extra });
const dialogue = (name: string, twee = ":: Start\nHi") => ({ v: 1, type: "dialogue", definition: { name, twee } });

assert.equal(commonLedgerKey("src/dialogues/x.twee"), "common:src/dialogues/x.twee");
assert.equal(commonFile("dialogue", "x"), "src/dialogues/x.twee");
assert.equal(commonFile("shop", "x"), "src/shops/x.json");
assert.equal(commonFile("story", "x"), "src/story/x.twee");
assert.equal(commonFile("story", "x", "fantasy"), "src/story/published/fantasy/x.twee");

// A pulled file is compared by revision; a hand edit returns it to timestamp comparison.
assert.equal(commonRevisionWins({ rev: 3, publishedAt: "2026-01-01T00:00:00Z" }), true);
assert.equal(commonRevisionWins({ rev: 3 }, { rev: 2, entry: entry("a", "2026-12-03T00:00:00Z") }), true);
assert.equal(commonRevisionWins({ rev: 2, publishedAt: "2026-12-05T00:00:00Z" }, { rev: 2, entry: entry("a", "2026-12-03T00:00:00Z") }), false);
assert.equal(commonRevisionWins({ rev: 1, publishedAt: "2026-12-05T00:00:00Z" }, { rev: 2, entry: entry("a", "2026-12-03T00:00:00Z") }), false);
assert.equal(commonRevisionWins({ rev: 2, publishedAt: "2026-12-05T00:00:00Z" },
  { rev: 2, entry: entry("a", "2026-12-03T00:00:00Z", { repoEdited: true }) }), true);
assert.equal(commonRevisionWins({ rev: 3, publishedAt: "2026-12-05T00:00:00Z" },
  { rev: 2, entry: entry("a", "2026-12-03T00:00:00Z", { repoEdited: true }) }), true);
assert.equal(commonRevisionWins({ rev: 3, publishedAt: "2026-12-01T00:00:00Z" },
  { rev: 2, entry: entry("a", "2026-12-03T00:00:00Z", { repoEdited: true }) }), false);
assert.equal(commonRevisionWins({ rev: 1, publishedAt: "2026-12-05T00:00:00Z" },
  { entry: entry("a", "2026-12-03T00:00:00Z") }), true);
assert.equal(commonRevisionWins({ rev: 1, publishedAt: "2026-12-02T00:00:00Z" },
  { entry: entry("a", "2026-12-03T00:00:00Z") }), false);
assert.equal(commonRevisionWins({ rev: 1, publishedAt: "not a date" }, { entry: entry("a", "2026-12-03T00:00:00Z") }), false);
assert.equal(commonRevisionWins({ rev: 1 }, { entry: entry("a", "2026-12-03T00:00:00Z") }), false);

// A world copy masks a global story only while the global one is no newer.
assert.equal(useWorldStory(), true);
assert.equal(useWorldStory(entry("a", "2026-12-03T00:00:00Z")), false);
assert.equal(useWorldStory(undefined, entry("b", "2026-12-03T00:00:00Z")), true);
assert.equal(useWorldStory(entry("a", "2026-12-04T00:00:00Z"), entry("b", "2026-12-03T00:00:00Z")), false);
assert.equal(useWorldStory(entry("a", "2026-12-02T00:00:00Z"), entry("b", "2026-12-03T00:00:00Z")), true);
assert.equal(useWorldStory(entry("a", "2026-12-03T00:00:00Z"), entry("b", "2026-12-03T00:00:00Z")), true);

// A draft warns when the repo hash changed, or (without a stored hash) when the repo is newer than it started.
const repo = entry("repo", "2026-12-03T00:00:00Z");
assert.equal(commonDraftChanged({ updated: 0 }, undefined), false);
assert.equal(commonDraftChanged({ updated: 0, builtin: { hash: "repo", startedAt: 1 } }, repo), false);
assert.equal(commonDraftChanged({ updated: 0, builtin: { hash: "old", startedAt: 1 } }, repo), true);
assert.equal(commonDraftChanged({ updated: 0, builtin: { startedAt: Date.parse("2026-12-02T00:00:00Z") } }, repo), true);
assert.equal(commonDraftChanged({ updated: 0, builtin: { startedAt: Date.parse("2026-12-04T00:00:00Z") } }, repo), false);
assert.equal(commonDraftChanged({ updated: Date.parse("2026-12-02T00:00:00Z"), builtin: { startedAt: undefined as unknown as number } }, repo), true);

// The newest valid revision is read once; a losing head does not let an older revision resurface.
{
  const requests: number[] = [];
  const rows = [{ name: "r3", created_at: "2026-12-05T00:00:00Z" }, { name: "r2", created_at: "2026-12-03T00:00:00Z" }];
  const found = await readCommonRevision("dialogue", "x", rows, async rev => {
    requests.push(rev);
    return dialogue("New");
  }, { rev: 2, entry: entry("a", "2026-12-03T00:00:00Z") });
  assert.deepEqual(requests, [3]);
  assert.equal(found?.rev, 3);
  assert.equal(found?.publishedAt, "2026-12-05T00:00:00Z");
  assert.equal(found?.definition.name, "New");
}
{
  const requests: number[] = [];
  const found = await readCommonRevision("dialogue", "x", [{ name: "r3" }, { name: "r2" }], async rev => {
    requests.push(rev);
    return rev === 3 ? { ...dialogue("New"), publishedAt: "2026-12-01T00:00:00Z" } : dialogue("Older");
  }, { entry: entry("a", "2026-12-03T00:00:00Z") });
  assert.deepEqual(requests, [3]);
  assert.equal(found, undefined);
}
{
  const requests: number[] = [];
  const found = await readCommonRevision("dialogue", "x", [{ name: "r3" }, { name: "r2", created_at: "2026-12-04T00:00:00Z" }], async rev => {
    requests.push(rev);
    return rev === 3 ? null : dialogue("Two");
  }, { entry: entry("a", "2026-12-01T00:00:00Z") });
  assert.deepEqual(requests, [3, 2]);
  assert.equal(found?.rev, 2);
}
{
  const requests: number[] = [];
  const found = await readCommonRevision("dialogue", "x", [{ name: "r1" }], async rev => {
    requests.push(rev);
    return { ...dialogue("Meta time"), publishedAt: "2026-12-06T00:00:00Z" };
  }, { entry: entry("a", "2026-12-03T00:00:00Z") });
  assert.deepEqual(requests, [1]);
  assert.equal(found?.publishedAt, "2026-12-06T00:00:00Z");
}
{
  const requests: number[] = [];
  const found = await readCommonRevision("dialogue", "x", [{ name: "r3" }], async rev => {
    requests.push(rev);
    return dialogue("Same");
  }, { rev: 3, entry: entry("a", "2026-12-03T00:00:00Z") });
  assert.deepEqual(requests, []);
  assert.equal(found, undefined);
}

console.log("commonRevisions ok");
