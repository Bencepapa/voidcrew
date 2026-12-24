// Run: npx tsx src/game/lightSource.test.ts
import assert from "node:assert/strict";
import {
  LEFT, addItem, addLoot, emptyInventory, handLoc, handsOf, lightCrewId, lightLoc, moveSlot, packLoc, parseInventory, slotAt,
  type Inventory, type Slot,
} from "./inventory";
import { itemRules } from "./itemRules";
import { itemInfo } from "./itemInfo";
import {
  CANDLE_BURN_MS, LIGHT_SOURCES, LIGHT_SPELL_MS, TORCH_BURN_MS, WISP_BOTTLE_BURN_MS, activeLight, burnLight,
  isLightSlotItem, lightFraction, lightOutput, lightSlotOf,
} from "./lightSource";
import { WISP_COLOR } from "./wisp";

const rules = itemRules;
const withLight = (item: string, extra: Partial<Slot> = {}): Inventory => {
  const inv = emptyInventory(4);
  return { ...inv, hands: { ...inv.hands, [lightCrewId]: [{ item, qty: 1, ...extra }, null] } };
};
const withPack = (inv: Inventory, pack: (Slot | null)[]): Inventory => ({ ...inv, pack });

// --- definitions ---
assert.equal(LIGHT_SOURCES.torch.brightness, 1);
assert.equal(LIGHT_SOURCES.torch.range, 8);
assert.equal(LIGHT_SOURCES.torch.color, "#ff8a3a");
assert.equal(LIGHT_SOURCES.torch.durationMs, 5 * 60 * 1000);
assert.equal(LIGHT_SOURCES.lantern.brightness, 0.6);
assert.equal(LIGHT_SOURCES.lantern.range, 5);
assert.equal(LIGHT_SOURCES.lantern.color, "#ffd76a");
assert.equal(LIGHT_SOURCES.lantern.durationMs, 10 * 60 * 1000);
assert.equal(TORCH_BURN_MS, 300000);
assert.equal(CANDLE_BURN_MS, 600000);
assert.equal(LIGHT_SPELL_MS, 120000);
// the bottled wisp: 20% brightness, reach 3, pale blue, eight minutes
assert.equal(WISP_BOTTLE_BURN_MS, 8 * 60 * 1000);
assert.equal(LIGHT_SOURCES.wisp.brightness, 0.2);
assert.equal(LIGHT_SOURCES.wisp.range, 3);
assert.equal(LIGHT_SOURCES.wisp.color, WISP_COLOR);
assert.equal(LIGHT_SOURCES.wisp.durationMs, WISP_BOTTLE_BURN_MS);
assert.equal(LIGHT_SOURCES.wisp.effect, "wisp");
// the light spell: 80% brightness, reach 7, pale blue-violet, two minutes
assert.equal(LIGHT_SOURCES.spell.brightness, 0.8);
assert.equal(LIGHT_SOURCES.spell.range, 7);
assert.equal(LIGHT_SOURCES.spell.color, "#b7a8ff");
assert.equal(LIGHT_SOURCES.spell.durationMs, LIGHT_SPELL_MS);
assert.equal(LIGHT_SOURCES.spell.effect, "spell");
assert.ok(isLightSlotItem("torch") && isLightSlotItem("lantern") && !isLightSlotItem("candle"));
assert.ok(isLightSlotItem("wisp_bottle") && !isLightSlotItem("empty_bottle"));
assert.equal(itemRules.lightOk?.("torch"), true);
assert.equal(itemRules.lightOk?.("lantern"), true);
assert.equal(itemRules.lightOk?.("wisp_bottle"), true);
assert.equal(itemRules.lightOk?.("empty_bottle"), false);
assert.equal(itemRules.lightOk?.("candle"), false);
assert.equal(itemRules.lightOk?.("medkit"), false);
assert.equal(itemRules.lightOk?.("weapon:pistol"), false);
assert.equal(itemRules.stackMax("torch"), 1);
assert.equal(itemRules.stackMax("lantern"), 1);

// --- the light slot: only a source fits, and moving keeps its fuel ---
{
  let inv = withPack(emptyInventory(4), [{ item: "torch", qty: 1, fuel: 123456 }, { item: "candle", qty: 3 }, null, null]);
  const moved = moveSlot(inv, packLoc(0), lightLoc(), rules);
  assert.equal(moved.ok, true);
  if (moved.ok) {
    inv = moved.inv;
    assert.deepEqual(handsOf(inv, lightCrewId)[0], { item: "torch", qty: 1, fuel: 123456 });
    assert.deepEqual(slotAt(inv, packLoc(0)), null);
  }
  // a medkit or a candle may not go in the light slot
  assert.deepEqual(moveSlot(inv, packLoc(1), lightLoc(), rules), { ok: false, reason: "place" });
  const med = addItem(inv, "medkit", 1, rules).inv;
  assert.equal(moveSlot(med, packLoc(2), lightLoc(), rules).ok, false);
  // and the source goes back to the pack with its fuel
  const back = moveSlot(inv, lightLoc(), packLoc(0), rules);
  assert.equal(back.ok, true);
  if (back.ok) assert.deepEqual(slotAt(back.inv, packLoc(0)), { item: "torch", qty: 1, fuel: 123456 });
  // the light crew is not a real crewmate
  assert.deepEqual(handLoc(lightCrewId, LEFT), lightLoc());
}

// --- a half-burnt item does not merge with a fresh one, and saves/loads with its fuel ---
{
  const inv = withPack(emptyInventory(4), [{ item: "candle", qty: 1, fuel: 65432 }, { item: "candle", qty: 2 }, null, null]);
  // adding a fresh candle goes onto the fresh stack, not onto the burnt one
  const r = addItem(inv, "candle", 1, rules);
  assert.equal(r.inv.pack[0]?.fuel, 65432);
  assert.equal(r.inv.pack[0]?.qty, 1);
  assert.deepEqual(r.inv.pack[1], { item: "candle", qty: 3 });
  // loot with fuel keeps it when it fits
  const looted = addLoot(emptyInventory(1), "torch", 1, rules, undefined, 5000);
  assert.deepEqual(looted.inv.pack[0], { item: "torch", qty: 1, fuel: 5000 });
  // a half-burnt torch in the light slot does not merge anywhere either
  const burnt = withLight("torch", { fuel: 120000 });
  const loaded = parseInventory(
    { pack: [{ item: "torch", qty: 1, fuel: 120000 }], hands: { [lightCrewId]: [{ item: "torch", qty: 1, fuel: 120000 }, null] } },
    rules,
  )!;
  assert.equal(loaded.pack[0]?.fuel, 120000);
  assert.equal(handsOf(loaded, lightCrewId)[0]?.fuel, 120000);
  const extra = parseInventory({ pack: [null, { item: "torch", qty: 1, fuel: 5000 }] }, rules, undefined, 1);
  assert.ok(extra);
  assert.equal(extra.pack[0]?.fuel, 5000);
  assert.equal(burnt.hands[lightCrewId][0]?.fuel, 120000);
}

// --- active light ---
{
  assert.equal(activeLight(emptyInventory()), null);
  const torch = activeLight(withLight("torch"));
  assert.equal(torch?.kind, "torch");
  assert.equal(torch?.remainingMs, TORCH_BURN_MS);
  assert.equal(lightFraction(torch), 1);
  const half = activeLight(withLight("torch", { fuel: 150000 }));
  assert.equal(half?.remainingMs, 150000);
  assert.equal(lightFraction(half), 0.5);
  // lantern alone: 0; with a candle in the pack: ready; with fuel loaded: burning
  assert.equal(activeLight(withLight("lantern")), null);
  let inv = withLight("lantern");
  inv = withPack(inv, [{ item: "candle", qty: 1 }, null, null, null]);
  const ready = activeLight(inv);
  assert.equal(ready?.kind, "lantern");
  assert.equal(ready?.needsCandle, true);
  assert.equal(ready?.remainingMs, CANDLE_BURN_MS);
  const loaded = activeLight(withLight("lantern", { fuel: 300000 }));
  assert.equal(loaded?.remainingMs, 300000);
  assert.equal(loaded?.needsCandle, false);
  // the light spell works with an empty slot and overrides a torch or lantern
  const spell = activeLight(emptyInventory(), 60000);
  assert.equal(spell?.kind, "spell");
  assert.equal(spell?.remainingMs, 60000);
  assert.equal(spell?.durationMs, LIGHT_SPELL_MS);
  assert.equal(lightFraction(spell), 0.5);
  const overriding = activeLight(withLight("torch", { fuel: 100000 }), 30000);
  assert.equal(overriding?.kind, "spell");
  assert.equal(overriding?.remainingMs, 30000);
  // once it is over the slot's own source is back
  assert.equal(activeLight(withLight("torch", { fuel: 100000 }), 0)?.kind, "torch");
  // the bottled wisp: full 8 minutes, half-used keeps its remaining time
  const wisp = activeLight(withLight("wisp_bottle"));
  assert.equal(wisp?.kind, "wisp");
  assert.equal(wisp?.remainingMs, WISP_BOTTLE_BURN_MS);
  assert.equal(activeLight(withLight("wisp_bottle", { fuel: 120000 }))?.remainingMs, 120000);
  assert.equal(lightFraction(activeLight(withLight("wisp_bottle", { fuel: WISP_BOTTLE_BURN_MS / 2 }))), 0.5);
  assert.equal(activeLight(withLight("empty_bottle")), null);
}

// --- burning on game time ---
{
  // torch: burns its slot's fuel, then the burnt-out torch is removed (no auto replace)
  let inv = withLight("torch", { fuel: 100000 });
  inv = withPack(inv, [{ item: "torch", qty: 1 }, null, null, null]);
  const b1 = burnLight(inv, 40000);
  assert.equal(b1.changed, true);
  assert.equal(lightSlotOf(b1.inv)?.fuel, 60000);
  const b2 = burnLight(b1.inv, 60000);
  assert.equal(b2.changed, true);
  assert.equal(lightSlotOf(b2.inv), null);
  assert.equal(slotAt(b2.inv, packLoc(0))?.item, "torch", "a spare torch is not auto-equipped");
  // a paused (0 ms) tick changes nothing
  assert.equal(burnLight(inv, 0).changed, false);
  // a fresh torch starts at 5 minutes and gets an explicit fuel once burnt
  const fresh = burnLight(withLight("torch"), 1000).inv;
  assert.equal(lightSlotOf(fresh)?.fuel, TORCH_BURN_MS - 1000);

  // lantern + candle: takes a candle from the pack, burns it, keeps the lantern
  let lantern = withLight("lantern");
  lantern = withPack(lantern, [{ item: "candle", qty: 2 }, null, null, null]);
  const l1 = burnLight(lantern, 60000);
  assert.equal(lightSlotOf(l1.inv)?.item, "lantern");
  assert.equal(lightSlotOf(l1.inv)?.fuel, CANDLE_BURN_MS - 60000);
  assert.equal(slotAt(l1.inv, packLoc(0))?.qty, 1, "one candle consumed");
  // the current candle burns out: the lantern stays, and the next candle is taken when it burns again
  const l2 = burnLight(l1.inv, CANDLE_BURN_MS - 60000);
  assert.equal(lightSlotOf(l2.inv)?.item, "lantern");
  assert.equal(lightSlotOf(l2.inv)?.fuel, undefined);
  assert.equal(slotAt(l2.inv, packLoc(0))?.qty, 1);
  const l3 = burnLight(l2.inv, 1000);
  assert.equal(slotAt(l3.inv, packLoc(0)), null, "the second candle is consumed");
  assert.equal(lightSlotOf(l3.inv)?.fuel, CANDLE_BURN_MS - 1000);
  // with no candle at all the lantern is dark and nothing changes
  const l4 = burnLight(l3.inv, CANDLE_BURN_MS);
  assert.equal(lightSlotOf(l4.inv)?.fuel, undefined);
  assert.equal(burnLight(l4.inv, 1000).changed, false);
  // a light spell overrides the slot: neither a torch nor a candle burns meanwhile
  const torchSlot = withLight("torch", { fuel: 100000 });
  const heldTorch = burnLight(torchSlot, 60000, 60000);
  assert.equal(heldTorch.changed, false);
  assert.equal(lightSlotOf(heldTorch.inv)?.fuel, 100000);
  const lanternCandle = withPack(withLight("lantern"), [{ item: "candle", qty: 1 }, null, null, null]);
  const heldCandle = burnLight(lanternCandle, 60000, 1000);
  assert.equal(heldCandle.changed, false);
  assert.equal(slotAt(heldCandle.inv, packLoc(0))?.qty, 1);

  // bottled wisp: burns its fuel, then the slot holds an empty bottle again
  let bottle = withLight("wisp_bottle", { fuel: 100000 });
  const w1 = burnLight(bottle, 40000);
  assert.equal(w1.changed, true);
  assert.equal(lightSlotOf(w1.inv)?.item, "wisp_bottle");
  assert.equal(lightSlotOf(w1.inv)?.fuel, 60000);
  const w2 = burnLight(w1.inv, 60000);
  assert.equal(w2.changed, true);
  assert.deepEqual(lightSlotOf(w2.inv), { item: "empty_bottle", qty: 1 });
  // a fresh bottle starts at 8 minutes, and a spell holds it meanwhile
  assert.equal(lightSlotOf(burnLight(withLight("wisp_bottle"), 1000).inv)?.fuel, WISP_BOTTLE_BURN_MS - 1000);
  const heldBottle = burnLight(bottle, 60000, 60000);
  assert.equal(heldBottle.changed, false);
  assert.equal(lightSlotOf(heldBottle.inv)?.fuel, 100000);
}

// --- the fantasy party's own glow ---
{
  const base = { pointLightIntensity: 0, headlampColor: "#ff0000", nowMs: 12000, moving: false, needsSource: false, ownGlow: true };
  const dark = lightOutput({ ...base, headlamp: true, active: null });
  assert.equal(dark.color, "#6f8fd8", "nothing lit: the faint blue glow, not the headlamp");
  assert.ok(dark.range < 3 && dark.intensity > 0 && dark.intensity < 1.5);
  const lantern = activeLight(withLight("torch"));
  assert.ok(lightOutput({ ...base, headlamp: true, active: lantern }).range > dark.range, "a lantern takes its place");
  assert.equal(lightOutput({ ...base, headlamp: false, active: lantern }).color, dark.color, "switched off: the glow again");
}

// --- the point light: off switch means light uses a source; on switch is the old headlamp ---
{
  const base = { pointLightIntensity: 2.7, headlampColor: "#ff0000", nowMs: 12000, moving: false };
  // switch off: exactly the old headlamp, even with no source
  const old = lightOutput({ ...base, needsSource: false, headlamp: true, active: null });
  assert.equal(old.intensity, 2.7);
  assert.equal(old.color, "#ff0000");
  assert.equal(old.range, 8);
  assert.deepEqual(old.offset, [0, 0, 0]);
  assert.equal(lightOutput({ ...base, needsSource: false, headlamp: false, active: null }).intensity, 0);

  // switch on, empty / burnt: no light
  assert.equal(lightOutput({ ...base, needsSource: true, headlamp: true, active: null }).intensity, 0);
  const spent = { ...activeLight(withLight("torch"))!, remainingMs: 0 };
  assert.equal(lightOutput({ ...base, needsSource: true, headlamp: true, active: spent }).intensity, 0);
  // L puts it out
  const torchActive = activeLight(withLight("torch"))!;
  assert.equal(lightOutput({ ...base, needsSource: true, headlamp: false, active: torchActive }).intensity, 0);

  // torch: colour, range and strong flicker/position jitter from the source, headlampColor ignored
  const torch = lightOutput({ ...base, needsSource: true, headlamp: true, active: torchActive });
  assert.equal(torch.color, "#ff8a3a");
  assert.equal(torch.range, 8);
  assert.ok(torch.intensity > 0);
  assert.ok(Math.hypot(...torch.offset) > 0, "the torch light jitters");
  const torch2 = lightOutput({ ...base, nowMs: 12123, needsSource: true, headlamp: true, active: torchActive });
  assert.notEqual(torch.intensity, torch2.intensity);
  assert.equal(new Set([torch.offset[0], torch2.offset[0]]).size, 2);

  // lantern: 60%, yellow, reach 5, gentle tremble, and a sway while walking
  const lanternActive = activeLight(withPack(withLight("lantern"), [{ item: "candle", qty: 1 }, null, null, null]))!;
  const lantern = lightOutput({ ...base, needsSource: true, headlamp: true, active: lanternActive });
  assert.equal(lantern.color, "#ffd76a");
  assert.equal(lantern.range, 5);
  const lanternWalk = lightOutput({ ...base, moving: true, needsSource: true, headlamp: true, active: lanternActive });
  assert.notDeepEqual(lantern.offset, lanternWalk.offset);
  assert.ok(Math.abs(lanternWalk.side ?? 0) > Math.abs(lantern.side ?? 0));
  assert.ok(lantern.intensity > 0 && lantern.intensity < torch.intensity + 1);
  assert.ok(Math.abs(lantern.intensity / 2.7 - 0.6) < 0.05, "about 60% of the map's intensity");

  // last 20%: dimmer and stuttering
  const full = lightOutput({ ...base, needsSource: true, headlamp: true, active: torchActive });
  const lowActive = { ...torchActive, remainingMs: TORCH_BURN_MS * 0.1 };
  const low = lightOutput({ ...base, needsSource: true, headlamp: true, active: lowActive });
  assert.ok(low.intensity < full.intensity * 0.7, `${low.intensity} vs ${full.intensity}`);
  const lowLater = lightOutput({ ...base, nowMs: base.nowMs + 50, needsSource: true, headlamp: true, active: lowActive });
  assert.notEqual(low.intensity, lowLater.intensity, "the fading light stutters");

  // bottled wisp: 20%, reach 3, pale blue, barely pulsing (no jitter)
  const wispActive = activeLight(withLight("wisp_bottle"))!;
  const wisp = lightOutput({ ...base, needsSource: true, headlamp: true, active: wispActive });
  assert.equal(wisp.color, WISP_COLOR);
  assert.equal(wisp.range, 3);
  assert.deepEqual(wisp.offset, [0, 0, 0]);
  assert.ok(Math.abs(wisp.intensity / 2.7 - 0.2) < 0.02, "about 20% of the map's intensity");
  for (const ms of [0, 500, 1000, 1500, 3000]) {
    const v = lightOutput({ ...base, nowMs: ms, needsSource: true, headlamp: true, active: wispActive }).intensity / 2.7;
    assert.ok(Math.abs(v - 0.2) < 0.02, `barely pulses at ${ms}: ${v}`);
  }
  const wispDim = lightOutput({ ...base, needsSource: true, headlamp: true, active: { ...wispActive, remainingMs: WISP_BOTTLE_BURN_MS * 0.1 } });
  assert.ok(wispDim.intensity < wisp.intensity * 0.7, "the last 20% fades");
}

// --- the light spell: 80%, reach 7, pale blue-violet, slow pulse and calm float ---
{
  const base = { pointLightIntensity: 2.7, headlampColor: "#ff0000", nowMs: 12000, moving: false };
  const spellActive = activeLight(emptyInventory(), LIGHT_SPELL_MS)!;
  assert.equal(spellActive.kind, "spell");
  const lit = lightOutput({ ...base, needsSource: true, headlamp: true, active: spellActive });
  assert.equal(lit.color, "#b7a8ff");
  assert.equal(lit.range, 7);
  assert.ok(Math.abs(lit.intensity / base.pointLightIntensity - 0.8) < 0.05, "about 80% of the map's intensity");
  assert.ok(Math.hypot(...lit.offset) > 0, "the spell light floats");
  const later = lightOutput({ ...base, nowMs: 12100, needsSource: true, headlamp: true, active: spellActive });
  assert.notDeepEqual(lit.offset, later.offset);
  assert.ok(Math.abs(lit.intensity - later.intensity) < 0.05, "the pulse is slow and gentle");
  for (const ms of [0, 500, 1000, 1500, 2000, 2500]) {
    const v = lightOutput({ ...base, nowMs: ms, needsSource: true, headlamp: true, active: spellActive }).intensity / base.pointLightIntensity;
    assert.ok(Math.abs(v - 0.8) < 0.05, `pulse at ${ms}: ${v}`);
  }
  // L puts it out (the spell's own clock keeps running in the store)
  assert.equal(lightOutput({ ...base, needsSource: true, headlamp: false, active: spellActive }).intensity, 0);
  // the last 20% fades smoothly, without a stutter
  const fading = { ...spellActive, remainingMs: LIGHT_SPELL_MS * 0.1 };
  const dim = lightOutput({ ...base, needsSource: true, headlamp: true, active: fading });
  assert.ok(dim.intensity < lit.intensity * 0.7, `${dim.intensity} vs ${lit.intensity}`);
  const dimLater = lightOutput({ ...base, nowMs: base.nowMs + 50, needsSource: true, headlamp: true, active: fading });
  assert.ok(Math.abs(dim.intensity - dimLater.intensity) / dim.intensity < 0.05, "the spell fades without stuttering");

  // switch off: only the headlamp's colour and glow change, its strength and reach stay
  const lamp = lightOutput({ ...base, needsSource: false, headlamp: true, active: spellActive });
  assert.equal(lamp.color, "#b7a8ff");
  assert.equal(lamp.range, 8);
  assert.ok(Math.abs(lamp.intensity / base.pointLightIntensity - 1) < 0.05, "headlamp strength stays");
  assert.ok(Math.hypot(...lamp.offset) > 0);
  assert.equal(lightOutput({ ...base, needsSource: false, headlamp: false, active: spellActive }).intensity, 0);
  assert.equal(lightOutput({ ...base, needsSource: false, headlamp: true, active: null }).color, "#ff0000");
}

// --- item info says what the light items do ---
{
  const texts = { t: (key: string) => key, has: () => false };
  for (const item of ["torch", "lantern", "candle", "wisp_bottle"]) {
    const info = itemInfo(item, texts);
    assert.ok(info.lines.some((l) => l.startsWith("itemInfo.light") || l.startsWith("itemInfo.desc.")), `${item}: ${info.lines.join(" | ")}`);
  }
}

console.log("lightSource ok");
