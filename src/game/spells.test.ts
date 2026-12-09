// Run: npx tsx src/game/spells.test.ts
import assert from "node:assert/strict";
import { SPELLS, castProblem, castsLeft, pageRarity, spellComponent } from "./spells";

const missile = SPELLS.magic_missile;
const none = { 1: 0, 2: 0, 3: 0 } as const;
const ok = { caster: { hp: 20, en: 52 }, components: none, readyAt: 0, now: 100 };

// energy magic: mana only, no component
assert.equal(spellComponent(missile), null);
assert.equal(castProblem(missile, ok), null);
assert.equal(castProblem(missile, { ...ok, caster: undefined }), "noCaster");
assert.equal(castProblem(missile, { ...ok, caster: { hp: 0, en: 52 } }), "down");
assert.equal(castProblem(missile, { ...ok, caster: { hp: 20, en: 9 } }), "mana");
assert.equal(castProblem(missile, { ...ok, readyAt: 200 }), "cooldown");
assert.equal(castProblem(missile, { ...ok, readyAt: 100 }), null, "ready exactly at readyAt");
// the cooldown is checked before the mana
assert.equal(castProblem(missile, { ...ok, readyAt: 200, caster: { hp: 20, en: 0 } }), "cooldown");

// a fire spell wants a component of its page's rarity
const fire = { ...missile, school: "fire" as const, level: 3 };
assert.equal(spellComponent(fire), 2);
assert.equal(castProblem(fire, ok), "component");
assert.equal(castProblem(fire, { ...ok, components: { ...none, 2: 1 } }), null);

// the pages: I-II common, III-IV uncommon, V-VI rare
assert.deepEqual([1, 2, 3, 4, 5, 6].map(pageRarity), [1, 1, 2, 2, 3, 3]);

// how many casts are left
assert.equal(castsLeft(missile, 52, none), 5);
assert.equal(castsLeft(fire, 52, { ...none, 2: 2 }), 2);
assert.equal(castsLeft(fire, 25, { ...none, 2: 9 }), 2);
console.log("spells ok");
