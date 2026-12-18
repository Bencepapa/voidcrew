// Run: npx tsx src/game/attributes.test.ts
import assert from "node:assert/strict";
import { ATTRIBUTES, BONUSES, CREW_ATTRIBUTES, bonusesOf } from "./attributes";

for (const a of ATTRIBUTES) for (const row of Object.values(BONUSES[a])) assert.equal(row.length, 24, a);
assert.deepEqual(bonusesOf("str", 2), [["meleeAttack", -5], ["damage", -3]]);
assert.deepEqual(bonusesOf("str", 10), []);
assert.deepEqual(bonusesOf("int", 12), [["learn", 45], ["spellLevel", 3], ["trap", 5]]);
assert.deepEqual(bonusesOf("cha", 25), [["persuade", 6], ["discount", 40]]);
for (const values of Object.values(CREW_ATTRIBUTES)) for (const a of ATTRIBUTES) assert.ok(values[a] >= 8 && values[a] <= 18);
console.log("attributes: ok");
