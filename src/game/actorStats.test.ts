// Run: npx tsx src/game/actorStats.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";

// (the game's modules read Vite's import.meta.env / import.meta.glob, which plain node lacks: stand-ins are put in their place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { ACTOR_TYPES } = await import("./actors");
const { ACTOR_BEHAVIOURS, readActorStats } = await import("./actorStats");
const { applyActorStats } = await import("./actorStatsApply");
const { LOOT_TABLES, rollLoot } = await import("./items");
const { actorDefinitionOf, readActorDefinition } = await import("./sharedActorDefinition");
const { actorAppearance, applyActorAppearance, readActorAppearance } = await import("./builtinActorAppearance");

const { FANTASY_BEHAVIOURS } = await import("./fantasyBehaviours");
for (const behaviour of ACTOR_BEHAVIOURS) assert.ok(ACTOR_TYPES[behaviour] ?? FANTASY_BEHAVIOURS[behaviour as keyof typeof FANTASY_BEHAVIOURS], behaviour);

const goblin = ACTOR_TYPES.goblin1;
assert.equal(applyActorStats(goblin, "g", undefined), goblin, "nothing set: untouched");
assert.equal(readActorStats({}), undefined);
assert.deepEqual(readActorStats({ hp: 5, damage: [3, 1], accuracy: 9, behaviour: "nope", loot: "../nope", extra: 1 }), { hp: 5 });

const mage = applyActorStats(goblin, "g", { behaviour: "mage1", hp: 99, damage: [1, 2] });
assert.equal(mage.attackRange, ACTOR_TYPES.mage1.attackRange);
assert.equal(mage.melee, undefined);
assert.deepEqual([mage.hp, mage.damage, mage.sheet, mage.loot], [99, [1, 2], "goblin1", "mage"]);
assert.equal(applyActorStats(goblin, "g", { loot: "none" }).loot, undefined);

const table = { rolls: [1, 1] as [number, number], empty: 0, entries: [{ item: "coins", weight: 1, count: [7, 7] as [number, number] }] };
const rich = applyActorStats(goblin, "g", readActorStats({ loot: table })!);
assert.equal(rich.loot, "npc:g");
assert.deepEqual(rollLoot(rich.loot!, "key"), [{ item: "coins", count: 7 }]);
delete LOOT_TABLES["npc:g"];

// a published definition keeps the block, an old one stays without
const draft = {
  name: "X", width: 10, height: 10, cols: 1, roles: ["idle" as const], directions: Array.from({ length: 8 }, () => ({ col: 0, mirror: false })),
  offsets: [], worldHeight: 1, normal: null,
};
assert.equal("stats" in actorDefinitionOf(draft), false);
assert.deepEqual(readActorDefinition(actorDefinitionOf({ ...draft, stats: { hp: 3, attacksAll: true } }))!.stats, { hp: 3, attacksAll: true });

// a built-in's appearance likewise
const appearance = actorAppearance(goblin, 1);
const files = { diffuse: "/g.png" };
assert.equal(applyActorAppearance(goblin, 1, appearance, files)!.hp, goblin.hp);
assert.deepEqual(readActorAppearance({ ...appearance, stats: { hp: 200 } })!.stats, { hp: 200 });
// (ambient never fights, whatever is set)
assert.deepEqual(applyActorStats(goblin, "g", { damage: [5, 5] }, { ambient: true }).damage, [0, 0]);
console.log("actorStats ok");

// "attacks everything": a foe of no side of its own is shot too
{
  const { parseMap } = await import("./mapFormat");
  const { actorFromSpec, stepActors } = await import("./actors");
  const map = parseMap("stats", {
    name: "t", deck: 1, start: { x: 1, y: 3, facing: "E" },
    layout: Array.from({ length: 5 }, (_, y) => Array.from({ length: 9 }, (_, x) => (x === 0 || y === 0 || x === 8 || y === 4 ? "W" : ".")).join("")),
  } as unknown as Parameters<typeof parseMap>[1]);
  const spec = (actor: string, x: number) => actorFromSpec(map, { actor, cell: { x, y: 1 }, facing: "E", patrol: [] }, x, 0);
  const shots = () => stepActors(map, [spec("test_wild", 3), spec("skeleton1", 4)], 100000, { x: 1, y: 3 }, () => true).allyShots;
  ACTOR_TYPES.test_wild = ACTOR_TYPES.goblin1;
  assert.equal(shots().length, 0, "goblin and skeleton are on one side");
  ACTOR_TYPES.test_wild = applyActorStats(ACTOR_TYPES.goblin1, "w", { attacksAll: true });
  assert.ok(shots().some(shot => shot.actor === 3), "it turns on the skeleton");
  delete ACTOR_TYPES.test_wild;
}
