// Run: npx tsx scripts/pullCommonFiles.test.ts
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { commonFileHash } from "./builtinCommonInventory";
import { pullCommonFiles } from "./pullCommonFiles";
import { commonFile, commonLedgerKey, type CommonListEntry } from "../src/game/commonRevisions";
import type { BuiltinLedger } from "../src/game/builtinTextureIndex";

const root = await mkdtemp(join(tmpdir(), "voidcrew-common-test-"));
await mkdir(join(root, "src/game"), { recursive: true });
const write = async (file: string, text: string) => {
  await mkdir(dirname(join(root, file)), { recursive: true });
  await writeFile(join(root, file), text);
};
const read = (file: string) => readFile(join(root, file), "utf8");
const dialogue = (name: string, twee: string) => ({ v: 1, type: "dialogue", definition: { name, twee } });
const rows = (...items: [string, string?][]) => items.map(([name, created_at]) => ({ name, ...(created_at && { created_at }) }));
const warnings: string[] = [];
const originalWarn = console.warn;
console.warn = (...args: unknown[]) => { warnings.push(args.join(" ")); };
const warning = (text: string) => warnings.some(line => line.includes(text));

function options(ledger: BuiltinLedger, catalog: Record<string, unknown>, list: (prefix: string) => CommonListEntry[], getMeta: (folder: string, rev: number) => Promise<unknown>) {
  return { root, ledger, catalog: catalog as never, dryRun: false, list: async (prefix: string) => list(prefix),
    getMeta: async (folder: string, rev: number) => getMeta(folder, rev), retired: () => false, saveCatalog: async () => undefined };
}

try {
  const old = ":: StoryTitle\nOld\n\n:: Start\nOld\n";
  const newTwee = ":: StoryTitle\nNew\n\n:: Start\nNew\n";
  const file = commonFile("dialogue", "smith");
  const key = commonLedgerKey(file);

  // A hand-made repo file that changed after the store revision is kept.
  await write(file, old);
  let ledger: BuiltinLedger = { [key]: { hash: commonFileHash(old), changedAt: "2026-12-05T00:00:00Z" } };
  let catalog: Record<string, unknown> = {};
  let requests: string[] = [];
  await pullCommonFiles(options(ledger, catalog, prefix => prefix === "common/dialogue" ? rows(["smith"])
    : prefix === "common/dialogue/smith" ? rows(["r1", "2026-12-04T00:00:00Z"]) : [],
  async (folder, rev) => { requests.push(`${folder}:${rev}`); return dialogue("New", newTwee); }), ["fantasy"]);
  assert.equal(await read(file), old);
  assert.deepEqual(requests, ["common/dialogue/smith:1"]);
  assert.deepEqual((catalog as { dialogues?: Record<string, number> }).dialogues, {});
  assert.deepEqual(ledger[key], { hash: commonFileHash(old), changedAt: "2026-12-05T00:00:00Z" });
  assert.equal(warning("hand-made"), false);

  // A newer store revision replaces the hand-made file, records its publish time and keeps it a repo built-in.
  await write(file, old);
  ledger = { [key]: { hash: commonFileHash(old), changedAt: "2026-12-01T00:00:00Z" } };
  catalog = {};
  requests = [];
  warnings.length = 0;
  let meta: unknown = dialogue("New", newTwee);
  await pullCommonFiles(options(ledger, catalog, prefix => prefix === "common/dialogue" ? rows(["smith"])
    : prefix === "common/dialogue/smith" ? rows(["r1", "2026-12-02T00:00:00Z"]) : [],
  async (folder, rev) => { requests.push(`${folder}:${rev}`); return meta; }), ["fantasy"]);
  assert.equal(await read(file), newTwee);
  assert.deepEqual(requests, ["common/dialogue/smith:1"]);
  assert.deepEqual((catalog as { dialogues?: Record<string, number> }).dialogues, { smith: 1 });
  assert.deepEqual(ledger[key], { hash: commonFileHash(newTwee), changedAt: "2026-12-02T00:00:00Z", storeOnly: false });
  assert.equal(warning("Replacing hand-made dialogue smith"), true);

  // The same revision is not downloaded again, and a later one updates it without a second hand-made warning.
  requests = [];
  warnings.length = 0;
  await pullCommonFiles(options(ledger, catalog, prefix => prefix === "common/dialogue" ? rows(["smith"])
    : prefix === "common/dialogue/smith" ? rows(["r1", "2026-12-02T00:00:00Z"]) : [],
  async (folder, rev) => { requests.push(`${folder}:${rev}`); return dialogue("New", newTwee); }), ["fantasy"]);
  assert.deepEqual(requests, []);

  const newerTwee = ":: StoryTitle\nNewer\n\n:: Start\nNewer\n";
  requests = [];
  warnings.length = 0;
  meta = dialogue("Newer", newerTwee);
  await pullCommonFiles(options(ledger, catalog, prefix => prefix === "common/dialogue" ? rows(["smith"])
    : prefix === "common/dialogue/smith" ? rows(["r2", "2026-12-03T00:00:00Z"], ["r1", "2026-12-02T00:00:00Z"]) : [],
  async (folder, rev) => { requests.push(`${folder}:${rev}`); return meta; }), ["fantasy"]);
  assert.deepEqual(requests, ["common/dialogue/smith:2"]);
  assert.equal(await read(file), newerTwee);
  assert.deepEqual((catalog as { dialogues?: Record<string, number> }).dialogues, { smith: 2 });
  assert.deepEqual(ledger[key], { hash: commonFileHash(newerTwee), changedAt: "2026-12-03T00:00:00Z", storeOnly: false });
  assert.equal(warning("hand-made"), false);

  // A hand edit after a pull is newer than an older store revision, but a newer one replaces it.
  const hand = ":: StoryTitle\nHand\n\n:: Start\nHand\n";
  await write(file, hand);
  ledger[key] = { hash: commonFileHash(hand), changedAt: "2026-12-04T00:00:00Z", storeOnly: false, repoEdited: true };
  requests = [];
  warnings.length = 0;
  await pullCommonFiles(options(ledger, catalog, prefix => prefix === "common/dialogue" ? rows(["smith"])
    : prefix === "common/dialogue/smith" ? rows(["r3", "2026-12-03T00:00:00Z"]) : [],
  async (folder, rev) => { requests.push(`${folder}:${rev}`); return dialogue("Three", ":: StoryTitle\nThree\n\n:: Start\nThree\n"); }), ["fantasy"]);
  assert.equal(await read(file), hand);
  assert.deepEqual(requests, ["common/dialogue/smith:3"]);
  assert.equal(warning("hand-made"), false);

  requests = [];
  warnings.length = 0;
  const four = ":: StoryTitle\nFour\n\n:: Start\nFour\n";
  await pullCommonFiles(options(ledger, catalog, prefix => prefix === "common/dialogue" ? rows(["smith"])
    : prefix === "common/dialogue/smith" ? rows(["r4", "2026-12-05T00:00:00Z"], ["r3", "2026-12-03T00:00:00Z"]) : [],
  async (folder, rev) => { requests.push(`${folder}:${rev}`); return dialogue("Four", four); }), ["fantasy"]);
  assert.equal(await read(file), four);
  assert.equal(warning("Replacing hand-made dialogue smith"), true);
  assert.deepEqual(ledger[key], { hash: commonFileHash(four), changedAt: "2026-12-05T00:00:00Z", storeOnly: false });

  // A world story newer than a hand-made global story is written as a world copy; the global file stays.
  const globalFile = commonFile("story", "quest");
  const worldFile = commonFile("story", "quest", "fantasy");
  const globalText = ":: StoryTitle\nQuest\n\n:: FileData\n@kind global\n";
  const storyText = ":: StoryTitle\nQuest store\n\n:: FileData\n@kind global\n";
  await write(globalFile, globalText);
  ledger = { [commonLedgerKey(globalFile)]: { hash: commonFileHash(globalText), changedAt: "2026-12-01T00:00:00Z" } };
  catalog = {};
  requests = [];
  warnings.length = 0;
  await pullCommonFiles(options(ledger, catalog, prefix => prefix === "fantasy/story" ? rows(["quest"])
    : prefix === "fantasy/story/quest" ? rows(["r1", "2026-12-02T00:00:00Z"]) : [],
  async (folder, rev) => { requests.push(`${folder}:${rev}`); return { v: 1, type: "story", definition: { name: "Quest", twee: storyText } }; }), ["fantasy"]);
  assert.equal(await read(globalFile), globalText);
  assert.equal(await read(worldFile), storyText);
  assert.deepEqual((catalog as { stories?: { fantasy?: Record<string, number> } }).stories, { fantasy: { quest: 1 } });
  assert.deepEqual(ledger[commonLedgerKey(worldFile)], { hash: commonFileHash(storyText), changedAt: "2026-12-02T00:00:00Z", storeOnly: false });
  assert.equal(warning("Replacing hand-made story quest"), true);
} finally {
  console.warn = originalWarn;
  await rm(root, { recursive: true, force: true });
}

console.log("pullCommonFiles ok");
