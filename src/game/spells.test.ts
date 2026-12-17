// Run: npx tsx src/game/spells.test.ts
import assert from "node:assert/strict";
import { KNOWN_SPELLS, SPELLS, castProblem, castsLeft, pageRarity, spellComponent } from "./spells";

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

// a strike spell carries a weapon; the light spell is the other kind
assert.equal(missile.action.kind, "strike");
assert.ok(missile.action.kind === "strike" && missile.action.weapon.range === 7);

// the light spell: Balzaali knows it from the start, level 1 energy magic (mana only)
const light = SPELLS.magic_light;
assert.ok(light, "the light spell exists");
assert.equal(light.id, "magic_light");
assert.equal(light.level, 1);
assert.equal(light.school, "energy");
assert.equal(light.caster, "balzaali");
assert.equal(light.action.kind, "light");
assert.equal(light.icon, "s9-13");
assert.equal(spellComponent(light), null);
assert.ok(KNOWN_SPELLS.includes("magic_missile") && KNOWN_SPELLS.includes("magic_light"));
assert.equal(castProblem(light, ok), null);
assert.equal(castProblem(light, { ...ok, caster: { hp: 20, en: light.mana - 1 } }), "mana");
assert.equal(castProblem(light, { ...ok, readyAt: 200 }), "cooldown");
assert.equal(castsLeft(light, 50, none), Math.floor(50 / light.mana));
console.log("spells ok");
