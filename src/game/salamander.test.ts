// Run: npx tsx src/game/salamander.test.ts
import assert from "node:assert/strict";
import { emptyInventory, packLoc, type Inventory } from "./inventory";
import { ITEM_TYPES } from "./items";
import { itemRules, itemValue } from "./itemRules";
import type { ActorType } from "./actors";
import { BUILTIN_CREATURES } from "./builtinCreatures";
import { assetWorld } from "./worlds";
import { sell, sellPrice } from "./shop";
import { SALAMANDER_TAIL, catchSalamander } from "./salamander";

const invWith = (pack: Inventory["pack"]): Inventory => ({ ...emptyInventory(4), pack });
const rules = { ...itemRules, value: itemValue };

// the item exists, is a one-per-cell valuable worth a good price, and lives in the fantasy world
assert.equal(ITEM_TYPES[SALAMANDER_TAIL].category, "valuables");
assert.equal(ITEM_TYPES[SALAMANDER_TAIL].stack, 1);
assert.ok(itemValue(SALAMANDER_TAIL) >= 60, "a high sell value");
assert.equal(itemRules.stackMax(SALAMANDER_TAIL), 1);
assert.equal(assetWorld(SALAMANDER_TAIL), "fantasy");

// the creature is an ambient ground walker: no flight, no light, short dashes and long rests
const creature: ActorType = BUILTIN_CREATURES.salamander;
assert.equal(creature.ambient, true);
assert.equal(creature.passive !== undefined, true);
assert.equal(creature.wisp, undefined);
assert.equal(creature.elevation ?? 0, 0, "it lives on the ground");
assert.ok(creature.moveMs <= 250, "a short dash");
assert.ok(creature.waitMs >= creature.moveMs * 10, "a long rest after it");
assert.equal(assetWorld("salamander"), "fantasy");

// catching it drops its tail into the first free backpack cell, leaving everything else alone
{
  const inv = invWith([{ item: "scrap", qty: 2 }, null, null, null]);
  const caught = catchSalamander(inv);
  assert.ok(caught.ok);
  assert.deepEqual(caught.inv.pack[1], { item: SALAMANDER_TAIL, qty: 1 });
  assert.deepEqual(caught.inv.pack[0], { item: "scrap", qty: 2 });
  assert.equal(caught.inv.pack[2], null);
  assert.equal(inv.pack[1], null, "the old inventory is untouched");
}

// the tail goes into the first free cell, not into a hand, overflow or the pouch
{
  const inv: Inventory = {
    ...emptyInventory(2),
    pack: [null, { item: "torch", qty: 1 }],
    overflow: { scrap: 3 },
    pouch: [{ item: "bat_wing", qty: 1 }, null],
  };
  const caught = catchSalamander(inv);
  assert.ok(caught.ok);
  assert.deepEqual(caught.inv.pack[0], { item: SALAMANDER_TAIL, qty: 1 });
  assert.deepEqual(caught.inv.overflow, { scrap: 3 });
  assert.deepEqual(caught.inv.pouch, inv.pouch);
}

// a full backpack refuses the tail (the salamander stays free)
{
  const inv = invWith([{ item: "torch", qty: 1 }, { item: "candle", qty: 2 }, { item: "scrap", qty: 4 }, { item: "gem", qty: 1 }]);
  assert.deepEqual(catchSalamander(inv), { ok: false, reason: "pack" });
}

// the wizard's shop buys it: a pack tail sells for a good sum at its sell rate
{
  const wizard = { sellRate: 0.6 };
  const price = sellPrice(wizard, SALAMANDER_TAIL, rules);
  assert.equal(price, Math.round(itemValue(SALAMANDER_TAIL) * 0.6));
  assert.ok(price >= 40, `the wizard pays well (${price})`);
  const inv = invWith([{ item: SALAMANDER_TAIL, qty: 1 }, null, null, null]);
  const deal = sell(inv, 10, [], wizard, packLoc(0), rules);
  assert.ok(deal.ok);
  assert.equal(deal.credits, 10 + price);
  assert.equal(deal.item, SALAMANDER_TAIL);
  assert.equal(deal.qty, 1);
  assert.equal(deal.inv.pack[0], null);
  assert.deepEqual(deal.stock, [{ item: SALAMANDER_TAIL, qty: 1 }]);
}

console.log("salamander tests passed");
