import assert from "node:assert/strict";
import { register } from "node:module";
import { MAX_CREATURE_COUNT } from "./creatureSpawns";
import type { MapFile } from "./mapFormat";
import { attachmentContext } from "./mapEnvironment";
import { mapSharedRefs } from "./mapSharedRefs";
import { attachmentChance } from "./propAttachments";

// Plain Node has no Vite asset glob.
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("./mapFormat");
const { ACTOR_TYPES } = await import("./actors");

const base: MapFile = { name: "Test", deck: 1, start: { x: 0, y: 0, facing: "E" }, layout: ["."] };
const oldMap = parseMap("test", base);
assert.equal(oldMap.creatures, undefined);
const valid = { actor: "wolf1", chance: { base: 0.4 }, max: 2 };
const rich = {
  actor: "wolf1", tags: [" tree ", "tree", "grave"], max: 3.9, extra: true,
  chance: { base: 2, extra: true, mods: [{ when: "night", mul: 30, extra: true }, { when: "flag:awake", mul: -4 }] },
  respawn: { min: 15, max: -2, extra: true },
};
const invalid = [
  null, [], {}, { ...valid, actor: "missing" }, { ...valid, actor: "constructor" }, { ...valid, actor: 2 },
  { ...valid, max: "2" }, { ...valid, max: Infinity }, { ...valid, max: undefined },
  { ...valid, tags: "tree" }, { ...valid, tags: ["tree", 2] }, { ...valid, tags: [" "] },
  { ...valid, chance: undefined }, { ...valid, chance: { base: NaN } },
  { ...valid, chance: { base: 0.5, mods: {} } },
  ...["sunrise", "flag:", "flag: "].map(when => ({ ...valid, chance: { base: 0.5, mods: [{ when, mul: 1 }] } })),
  { ...valid, respawn: { min: 3 } },
];
const parse = (creatures: unknown) => parseMap("test", { ...base, creatures } as MapFile);
const map = parse([
  ...invalid, rich, valid,
  { ...valid, chance: { base: -1 }, max: -5 },
  { ...valid, max: 1e20 },
]);
assert.deepEqual(map.creatures, [
  { actor: "wolf1", tags: ["tree", "grave"], chance: { base: 1, mods: [{ when: "night", mul: 20 }, { when: "flag:awake", mul: 0 }] },
    max: 3, respawn: { min: 0, max: 15 } },
  valid,
  { ...valid, chance: { base: 0 }, max: 0 },
  { ...valid, max: MAX_CREATURE_COUNT },
]);
assert.equal(parse(invalid).creatures, undefined);
assert.equal(parse({}).creatures, undefined);
assert.equal(map.structureKey, oldMap.structureKey);
assert.deepEqual(parse(JSON.parse(JSON.stringify(map.creatures))).creatures, map.creatures);

const conditions = {
  ...valid, chance: { base: 0.1, mods: [
    { when: "day", mul: 8 }, { when: "dusk", mul: 2 }, { when: "night", mul: 3 },
    { when: "rain", mul: 4 }, { when: "snow", mul: 5 }, { when: "flag:awake", mul: 0.5 },
  ] },
};
const [row] = parse([conditions]).creatures!;
const ctx = attachmentContext({ timeOfDay: "dusk", weather: { type: "rain" } }, new Set(["awake"]));
assert.equal(attachmentChance(row, ctx), 0.4);

const shared = "fantasy_actor_0b8c1f6e-1111-4222-8333-444455556666";
assert.equal(parse([{ ...valid, actor: shared }]).creatures, undefined);
ACTOR_TYPES[shared] = ACTOR_TYPES.wolf1;
try {
  const parsed = parse([{ ...valid, actor: shared }]);
  assert.deepEqual(parsed.creatures, [{ ...valid, actor: shared }]);
  assert.deepEqual([...mapSharedRefs(parsed, { propTextures: () => [], doorTextures: () => [] }).actors], [shared]);
} finally {
  delete ACTOR_TYPES[shared];
}
