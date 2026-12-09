import assert from "node:assert/strict";
import { afterArmor, armorOf } from "./armor";
import { emptyInventory, gearCrew } from "./inventory";
import { itemRules } from "./itemRules";

let inv = emptyInventory();
assert.equal(armorOf(inv, "a"), 0);
inv = { ...inv, hands: { [gearCrew("head", "a")]: [{ item: "steel_helmet", qty: 1 }, null], a: [null, { item: "star_shield", qty: 1 }] } };
assert.equal(armorOf(inv, "a"), 4);
assert.equal(armorOf(inv, "a", 3), 7);
assert.equal(afterArmor(5, 4), 1);
assert.equal(afterArmor(9, 4), 5);
assert.equal(afterArmor(0, 4), 0);
// only the right box takes a helmet
assert.equal(itemRules.gearOk?.(gearCrew("feet", "a"), "steel_helmet"), false);
assert.equal(itemRules.gearOk?.(gearCrew("head", "a"), "steel_helmet"), true);
console.log("armor ok");