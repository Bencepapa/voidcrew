import assert from "node:assert/strict";
import { register } from "node:module";
import { actorPerformanceFixture } from "./actor-performance-fixture.mjs";

register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { createActors } = await import("../src/game/actors");
const { parseMap } = await import("../src/game/mapFormat");

for (const count of [8, 80]) {
  const active = actorPerformanceFixture(count, true);
  const idle = actorPerformanceFixture(count, false);
  assert.deepEqual(idle.actors.map(({ wake, ...actor }: typeof idle.actors[number]) => actor), active.actors);
  const standing = createActors(parseMap("npc-test", idle), 0);
  const patrol = createActors(parseMap("npc-test", active), 0);
  assert.equal(standing.length, count);
  assert.equal(patrol.length, count);
  assert(standing.every(actor => actor.dormant));
  assert(patrol.every(actor => !actor.dormant && actor.patrol.length === 2));
}
