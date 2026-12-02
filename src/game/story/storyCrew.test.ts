// Run: npx tsx src/game/story/storyCrew.test.ts
import assert from "node:assert/strict";
import { applyStatDelta, normalizeStat, resolveCheck, rollD20, statModifier, statValue } from "./storyCrew";

assert.equal(normalizeStat("HP"), "HP");
assert.equal(normalizeStat(" hp "), "HP");
assert.equal(normalizeStat("MP"), "EN");
assert.equal(normalizeStat("mana"), "EN");
assert.equal(normalizeStat("WIS"), undefined);

const crew = { id: "x", name: "X", role: "R", hp: 12, maxHp: 20, en: 3, maxEn: 8 };
assert.equal(statValue(crew, "HP"), 12);
assert.equal(statValue(crew, "EN"), 3);
assert.deepEqual(applyStatDelta(crew, "HP", 5), { ...crew, hp: 17 });
assert.deepEqual(applyStatDelta(crew, "HP", 50), { ...crew, hp: 20 });
assert.deepEqual(applyStatDelta(crew, "EN", -9), { ...crew, en: 0 });

assert.equal(statModifier(0), 0);
assert.equal(statModifier(4), 0);
assert.equal(statModifier(5), 1);
assert.equal(statModifier(20), 4);
// d20 + modifier >= target
assert.equal(resolveCheck(8, 20, 12), true);
assert.equal(resolveCheck(1, 4, 12), false);
// injectable dice stay in 1..20
assert.equal(rollD20(() => 0), 1);
assert.equal(rollD20(() => 0.999), 20);
assert.equal(rollD20(() => 1), 20);

console.log("storyCrew ok");
