// Run: npx tsx src/game/wisp.test.ts
import assert from "node:assert/strict";
import { addToPouch, emptyInventory, handsOf, lightCrewId, pouchOf, type Inventory } from "./inventory";
import { INGREDIENTS, isIngredient } from "./ingredients";
import { ITEM_TYPES } from "./items";
import {
  EMPTY_BOTTLE, WISP_BOTTLE, WISP_COLOR, WISP_LIGHT_INTENSITY, WISP_LIGHT_RANGE, WISP_SPARK,
  catchWisp, wispLightPulse,
} from "./wisp";

const invWith = (pack: Inventory["pack"]): Inventory => ({ ...emptyInventory(4), pack });
const countInPouch = (inv: Inventory, item: string) => pouchOf(inv).find((s) => s?.item === item)?.qty ?? 0;

// the items exist, the spark is an ingredient, and the wisp is a light slot source
assert.equal(ITEM_TYPES[EMPTY_BOTTLE].stack, 1);
assert.equal(ITEM_TYPES[WISP_BOTTLE].light, "wisp");
assert.equal(isIngredient(WISP_SPARK), true);
assert.equal(INGREDIENTS[WISP_SPARK].max > 0, true);
assert.equal(WISP_COLOR, "#93d2ff");
assert.ok(WISP_LIGHT_RANGE > 0 && WISP_LIGHT_INTENSITY > 0);
for (let t = 0; t < 20000; t += 137) {
  const pulse = wispLightPulse(t, 1.3);
  assert.ok(pulse > 0.9 && pulse < 1.1, `barely pulses (${pulse})`);
}

// with an empty bottle in the backpack: the bottle becomes a bottled wisp
{
  const inv = invWith([{ item: "scrap", qty: 2 }, { item: EMPTY_BOTTLE, qty: 1 }, null, null]);
  const caught = catchWisp(inv);
  assert.ok(caught.ok && caught.got === "bottle");
  assert.deepEqual(caught.inv.pack[1], { item: WISP_BOTTLE, qty: 1 });
  assert.deepEqual(caught.inv.pack[0], { item: "scrap", qty: 2 }, "the rest of the pack is untouched");
  assert.equal(caught.inv.pouch, undefined);
}

// an empty bottle in a hand or in the light slot does not count (the backpack only)
{
  const held = emptyInventory(4);
  const inv: Inventory = { ...held, hands: { [lightCrewId]: [{ item: EMPTY_BOTTLE, qty: 1 }, null] } };
  const caught = catchWisp(inv);
  assert.ok(caught.ok && caught.got === "spark");
  assert.equal(handsOf(caught.inv, lightCrewId)[0]?.item, EMPTY_BOTTLE);
  assert.equal(countInPouch(caught.inv, WISP_SPARK), 1);
}

// without a bottle: a wisp spark goes into the ingredient pouch (and stacks there)
{
  const inv = invWith([{ item: "scrap", qty: 2 }, null, null, null]);
  const first = catchWisp(inv);
  assert.ok(first.ok && first.got === "spark");
  assert.equal(countInPouch(first.inv, WISP_SPARK), 1);
  const second = catchWisp(first.inv);
  assert.ok(second.ok && second.got === "spark");
  assert.equal(countInPouch(second.inv, WISP_SPARK), 2);
}

// a full pouch refuses the spark (the wisp stays free)
{
  let inv = invWith([null, null, null, null]);
  inv = addToPouch(inv, WISP_SPARK, INGREDIENTS[WISP_SPARK].max, INGREDIENTS[WISP_SPARK].max).inv;
  assert.deepEqual(catchWisp(inv), { ok: false, reason: "pouch" });
  // but an empty bottle is still used when there is one
  const withBottle = invWith([{ item: EMPTY_BOTTLE, qty: 1 }, null, null, null]);
  const caught = catchWisp(withBottle);
  assert.ok(caught.ok && caught.got === "bottle");
}

console.log("wisp tests passed");
