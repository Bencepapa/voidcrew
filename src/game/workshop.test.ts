// Run: npx tsx src/game/workshop.test.ts
import assert from "node:assert/strict";
import { addToPouch, emptyInventory, pouchOf } from "./inventory";
import { allToMortars, craft, emptyWorkshop, fromMortar, parseWorkshop, toMortar, unitsOf } from "./workshop";

const pouchWith = (...stacks: [string, number][]) => stacks.reduce((inv, [item, n]) => addToPouch(inv, item, n, 99).inv, emptyInventory(4));

// a portion (per pieces) or the whole stack into the mortar of its rarity
{
  const inv = pouchWith(["swamp_petal", 7], ["honeydew", 2]);
  const r = toMortar(inv, emptyWorkshop(), 0, false, 3);
  assert.ok(r.ok);
  if (!r.ok) throw 0;
  assert.deepEqual(r.ws.loads[1], [{ item: "swamp_petal", qty: 3 }], "a swamp petal portion is 3 pieces");
  assert.equal(pouchOf(r.inv)[0]?.qty, 4);
  assert.equal(unitsOf(r.ws.loads[1]), 1);
  const whole = toMortar(r.inv, r.ws, 1, true, 3);
  assert.ok(whole.ok && whole.ws.loads[2][0].qty === 2 && pouchOf(whole.inv)[1] === null);
  // the bronze mortar only takes common ingredients
  assert.deepEqual(toMortar(inv, emptyWorkshop(), 1, true, 1), { ok: false, reason: "tier" });
  assert.deepEqual(toMortar(inv, emptyWorkshop(), 5, true, 3), { ok: false, reason: "empty" });
}

// four kinds at most in a mortar; everything goes in that fits
{
  const inv = pouchWith(["bat_wing", 1], ["goblin_ear", 1], ["charcoal", 1], ["peat_fungus", 1], ["ark_fruit", 2], ["eyeball", 1]);
  const all = allToMortars(inv, emptyWorkshop(), 1);
  assert.equal(all.ws.loads[1].length, 4);
  assert.deepEqual(pouchOf(all.inv).filter(Boolean).map((s) => s!.item), ["ark_fruit", "eyeball"], "a fifth kind and an uncommon one stay");
}

// crafting takes NEED units; back to the pouch
{
  let ws = emptyWorkshop();
  ws = { ...ws, loads: { ...ws.loads, 1: [{ item: "swamp_petal", qty: 7 }, { item: "charcoal", qty: 2 }] } };
  assert.equal(unitsOf(ws.loads[1]), 4);
  const made = craft(ws, 1, 3);
  assert.ok(made.ok);
  if (!made.ok) throw 0;
  assert.equal(made.ws.components[1], 1);
  assert.deepEqual(made.ws.loads[1], [{ item: "swamp_petal", qty: 1 }, { item: "charcoal", qty: 1 }]);
  assert.deepEqual(craft(made.ws, 1, 3), { ok: false, reason: "units" });
  assert.deepEqual(craft(ws, 1, 0), { ok: false, reason: "tier" });
  const back = fromMortar(emptyInventory(4), made.ws, 1, 0);
  assert.ok(back.ok && pouchOf(back.inv)[0]?.item === "swamp_petal" && back.ws.loads[1].length === 1);
}

// saved and read back; nonsense dropped
{
  const ws = parseWorkshop(JSON.parse(JSON.stringify({ loads: { 1: [{ item: "charcoal", qty: 2 }, { item: "eyeball", qty: 1 }], 3: "x" }, components: { 2: 4, 3: -1 } })));
  assert.deepEqual(ws.loads, { 1: [{ item: "charcoal", qty: 2 }], 2: [], 3: [] });
  assert.deepEqual(ws.components, { 1: 0, 2: 4, 3: 0 });
  assert.deepEqual(parseWorkshop(null), emptyWorkshop());
}

console.log("workshop.test.ts: ok");
