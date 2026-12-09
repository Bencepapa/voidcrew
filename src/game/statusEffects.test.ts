import assert from "node:assert/strict";
import { addEffect, clearEffects, effectsOf, hasEffect, shieldOf, tickEffects } from "./statusEffects";

clearEffects();
addEffect("a", "poison", 1000, 3000, 2);
addEffect("a", "shield", 1000, 5000, 3);
assert.equal(shieldOf("a", 1500), 3);
assert.deepEqual(tickEffects(1500), [{ id: "a", kind: "poison", damage: 2 }]);
// renewing keeps the longer end and the stronger power
addEffect("a", "poison", 1500, 1000, 1);
assert.equal(effectsOf("a").find((e) => e.kind === "poison")?.until, 4000);
assert.equal(effectsOf("a").find((e) => e.kind === "poison")?.power, 2);
// expired ones go
assert.deepEqual(tickEffects(4500), [{ id: "a", kind: "shield", damage: 0 }].filter(() => false));
assert.equal(hasEffect("a", "poison", 4500), false);
assert.equal(shieldOf("a", 6500), 0);
console.log("statusEffects ok");