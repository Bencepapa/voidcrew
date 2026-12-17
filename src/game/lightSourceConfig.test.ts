// Run: npx tsx src/game/lightSourceConfig.test.ts
import assert from "node:assert/strict";
import { emptyInventory, lightCrewId, type Inventory, type Slot } from "./inventory";
import { WISP_COLOR } from "./wisp";
import {
  DEFAULT_LIGHT_SETTINGS, isLightSourceDefault, lightSettingsEqual, normalizeLightSettings, normalizeLightSource,
  overlayLightSettings, patchLightSource, readLightSettingsDefinition, readSharedLightMeta, resetLightSource,
  setActiveLightSettings, sharedLightMeta, type LightSourceSettings,
} from "./lightSourceConfig";
import {
  activeLight, burnLight, lightOutput, lightSlotOf, lightSourceDuration,
} from "./lightSource";

const withLight = (item: string, extra: Partial<Slot> = {}): Inventory => {
  const inv = emptyInventory(4);
  return { ...inv, hands: { ...inv.hands, [lightCrewId]: [{ item, qty: 1, ...extra }, null] } };
};
const withPack = (inv: Inventory, pack: (Slot | null)[]): Inventory => ({ ...inv, pack });
const apply = (patch: Partial<Record<"torch" | "lantern" | "spell" | "wisp", Partial<LightSourceSettings>>>) => {
  let next = normalizeLightSettings(DEFAULT_LIGHT_SETTINGS);
  for (const [kind, change] of Object.entries(patch) as [keyof typeof patch, Partial<LightSourceSettings>][]) {
    next = patchLightSource(next, kind, change);
  }
  setActiveLightSettings(next);
};
const resetActive = () => setActiveLightSettings(DEFAULT_LIGHT_SETTINGS);
const assertZero = (offset: readonly number[], message?: string) =>
  assert.ok(offset.every(value => Math.abs(value) < 1e-12), message);

// --- defaults are the original hand-tuned values ---
assert.deepEqual(DEFAULT_LIGHT_SETTINGS.torch, { brightness: 1, range: 8, color: "#ff8a3a", burnMinutes: 5, flicker: 1 });
assert.deepEqual(DEFAULT_LIGHT_SETTINGS.lantern, { brightness: 0.6, range: 5, color: "#ffd76a", burnMinutes: 10, flicker: 1 });
assert.deepEqual(DEFAULT_LIGHT_SETTINGS.spell, { brightness: 0.8, range: 7, color: "#b7a8ff", burnMinutes: 2, flicker: 1 });
assert.deepEqual(DEFAULT_LIGHT_SETTINGS.wisp, { brightness: 0.2, range: 3, color: WISP_COLOR, burnMinutes: 8, flicker: 1 });
assert.ok(lightSettingsEqual(undefined, DEFAULT_LIGHT_SETTINGS));
assert.ok(lightSettingsEqual("not a record", DEFAULT_LIGHT_SETTINGS));
assert.ok(isLightSourceDefault(DEFAULT_LIGHT_SETTINGS, "torch"));
assert.ok(isLightSourceDefault(normalizeLightSettings(undefined), "wisp"));

// --- missing or broken fields fall back, valid ones are clamped ---
{
  const raw = {
    torch: { brightness: 99, range: -4, color: "red", burnMinutes: 0, flicker: "x" },
    lantern: { brightness: 0.3, range: 12.5, color: "#AABBCC", burnMinutes: 1.5, flicker: 0 },
    spell: null,
    wisp: { range: 1e9, brightness: Number.NaN, color: "#abc", burnMinutes: Infinity },
  };
  const settings = normalizeLightSettings(raw);
  assert.deepEqual(settings.torch, { brightness: 2, range: 1, color: "#ff8a3a", burnMinutes: 0.1, flicker: 1 });
  assert.deepEqual(settings.lantern, { brightness: 0.3, range: 12.5, color: "#aabbcc", burnMinutes: 1.5, flicker: 0 });
  assert.deepEqual(settings.spell, DEFAULT_LIGHT_SETTINGS.spell);
  assert.deepEqual(settings.wisp, { ...DEFAULT_LIGHT_SETTINGS.wisp, range: 20 });
  assert.deepEqual(normalizeLightSource("torch", undefined), DEFAULT_LIGHT_SETTINGS.torch);
  assert.deepEqual(normalizeLightSource("torch", { range: 4 }), { ...DEFAULT_LIGHT_SETTINGS.torch, range: 4 });
  assert.deepEqual(normalizeLightSettings(42), DEFAULT_LIGHT_SETTINGS);
  assert.deepEqual(normalizeLightSettings([]), DEFAULT_LIGHT_SETTINGS);
}

// --- shared record: validated, missing/broken falls back ---
{
  assert.equal(readLightSettingsDefinition(null), undefined);
  assert.equal(readLightSettingsDefinition("x"), undefined);
  assert.equal(readLightSettingsDefinition([]), undefined);
  assert.equal(readSharedLightMeta(null), undefined);
  assert.equal(readSharedLightMeta({ type: "shop", definition: DEFAULT_LIGHT_SETTINGS }), undefined);
  assert.equal(readSharedLightMeta({ type: "light" }), undefined);
  assert.equal(readSharedLightMeta({ type: "light", definition: "broken" }), undefined);
  const meta = sharedLightMeta(3, {
    torch: { ...DEFAULT_LIGHT_SETTINGS.torch, brightness: 1.4, burnMinutes: 7.5 },
  }, "2026-12-17T10:00:00.000Z");
  assert.equal(meta.v, 1);
  assert.equal(meta.type, "light");
  assert.equal(meta.rev, 3);
  assert.ok(meta.publishedAt);
  const read = readSharedLightMeta(JSON.parse(JSON.stringify(meta)));
  assert.ok(read);
  assert.deepEqual(read.torch, { ...DEFAULT_LIGHT_SETTINGS.torch, brightness: 1.4, burnMinutes: 7.5 });
  assert.deepEqual(read.lantern, DEFAULT_LIGHT_SETTINGS.lantern);
  const broken = readSharedLightMeta({ type: "light", definition: { torch: { brightness: "bright", color: 12 } } });
  assert.deepEqual(broken, DEFAULT_LIGHT_SETTINGS);
}

// --- draft over published over defaults; patch, reset and default check ---
{
  const custom = patchLightSource(DEFAULT_LIGHT_SETTINGS, "torch", { brightness: 0.5, range: 12, color: "#123456", burnMinutes: 3, flicker: 0.5 });
  assert.equal(custom.torch.brightness, 0.5);
  assert.equal(custom.torch.range, 12);
  assert.equal(DEFAULT_LIGHT_SETTINGS.torch.brightness, 1, "the defaults are not mutated");
  assert.ok(!isLightSourceDefault(custom, "torch"));
  assert.ok(isLightSourceDefault(custom, "lantern"));
  assert.deepEqual(resetLightSource(custom, "torch"), DEFAULT_LIGHT_SETTINGS);
  const lanternOnly = patchLightSource(DEFAULT_LIGHT_SETTINGS, "lantern", { range: 9 });
  assert.deepEqual(resetLightSource(lanternOnly, "torch"), lanternOnly, "resetting one source leaves the others");
  const shared = patchLightSource(DEFAULT_LIGHT_SETTINGS, "wisp", { brightness: 0.5 });
  assert.deepEqual(overlayLightSettings(undefined, shared).wisp.brightness, 0.5);
  assert.deepEqual(overlayLightSettings(custom, shared).torch.brightness, 0.5, "a local draft wins");
  assert.deepEqual(overlayLightSettings(undefined, undefined), DEFAULT_LIGHT_SETTINGS);
}

// --- configured values reach the rules: duration and remaining-time clamping ---
{
  assert.equal(lightSourceDuration("torch"), 5 * 60 * 1000);
  apply({ torch: { burnMinutes: 2 }, lantern: { burnMinutes: 4 }, wisp: { burnMinutes: 1 }, spell: { burnMinutes: 1 } });
  assert.equal(lightSourceDuration("torch"), 120000);

  // fresh torch gets the new duration; an already burning torch keeps its time, clamped down to it
  const fresh = activeLight(withLight("torch"));
  assert.equal(fresh?.remainingMs, 120000);
  assert.equal(fresh?.durationMs, 120000);
  assert.equal(activeLight(withLight("torch", { fuel: 250000 }))?.remainingMs, 120000);
  assert.equal(activeLight(withLight("torch", { fuel: 60000 }))?.remainingMs, 60000);
  assert.equal(lightSlotOf(burnLight(withLight("torch"), 1000).inv)?.fuel, 119000);
  assert.equal(lightSlotOf(burnLight(withLight("torch", { fuel: 250000 }), 1000).inv)?.fuel, 119000);

  // lantern: a burning candle clamps to the new duration; a fresh candle starts at it
  assert.equal(activeLight(withLight("lantern", { fuel: 500000 }))?.remainingMs, 240000);
  const ready = activeLight(withPack(withLight("lantern"), [{ item: "candle", qty: 1 }, null, null, null]));
  assert.equal(ready?.remainingMs, 240000);
  assert.equal(ready?.needsCandle, true);
  const loaded = burnLight(withPack(withLight("lantern"), [{ item: "candle", qty: 1 }, null, null, null]), 1000).inv;
  assert.equal(lightSlotOf(loaded)?.fuel, 239000);
  assert.equal(lightSlotOf(burnLight(withLight("lantern", { fuel: 500000 }), 1000).inv)?.fuel, 239000);

  // wisp
  assert.equal(activeLight(withLight("wisp_bottle", { fuel: 400000 }))?.remainingMs, 60000);
  assert.equal(lightSlotOf(burnLight(withLight("wisp_bottle", { fuel: 400000 }), 1000).inv)?.fuel, 59000);

  // spell: the active spell clamps to the new duration
  assert.equal(lightSourceDuration("spell"), 60000);
  const spell = activeLight(emptyInventory(), 500000);
  assert.equal(spell?.remainingMs, 60000);
  assert.equal(spell?.durationMs, 60000);
  resetActive();
  assert.equal(lightSourceDuration("torch"), 300000);
  assert.equal(activeLight(withLight("torch", { fuel: 250000 }))?.remainingMs, 250000);
}

// --- configured brightness, range, colour and flicker strength ---
{
  const base = { pointLightIntensity: 2.7, headlampColor: "#ff0000", nowMs: 12000, moving: true };
  apply({
    torch: { brightness: 0.5, range: 12, color: "#102030", flicker: 0 },
    lantern: { brightness: 0.4, flicker: 0 },
    spell: { brightness: 0.9, range: 9, flicker: 0 },
  });

  const torchActive = activeLight(withLight("torch"))!;
  const torch = lightOutput({ ...base, needsSource: true, headlamp: true, active: torchActive });
  assert.equal(torch.color, "#102030");
  assert.equal(torch.range, 12);
  assert.ok(Math.abs(torch.intensity - 2.7 * 0.5) < 1e-9);
  assertZero(torch.offset);
  const torchLater = lightOutput({ ...base, nowMs: 15555, needsSource: true, headlamp: true, active: torchActive });
  assert.ok(Math.abs(torchLater.intensity - torch.intensity) < 1e-12);
  assertZero(torchLater.offset);

  const lanternActive = activeLight(withPack(withLight("lantern"), [{ item: "candle", qty: 1 }, null, null, null]))!;
  const lantern = lightOutput({ ...base, moving: true, needsSource: true, headlamp: true, active: lanternActive });
  assert.equal(lantern.color, "#ffd76a");
  assert.ok(Math.abs(lantern.intensity - 2.7 * 0.4) < 1e-9);
  assert.equal(lantern.side, 0);
  assert.ok(Math.abs(lantern.offset[0]) < 1e-12 && Math.abs(lantern.offset[2]) < 1e-12);
  assert.ok(Math.abs(lantern.offset[1] + 0.25) < 1e-12);

  const spellActive = activeLight(emptyInventory(), 100000)!;
  const spell = lightOutput({ ...base, needsSource: true, headlamp: true, active: spellActive });
  assert.equal(spell.color, "#b7a8ff");
  assert.equal(spell.range, 9);
  assert.ok(Math.abs(spell.intensity - 2.7 * 0.9) < 1e-9);
  assertZero(spell.offset);
  // switch off: headlamp strength stays, the source's colour and motion show
  const headlamp = lightOutput({ ...base, needsSource: false, headlamp: true, active: spellActive });
  assert.ok(Math.abs(headlamp.intensity - 2.7) < 1e-9);
  assert.equal(headlamp.range, 8);
  assert.equal(headlamp.color, "#b7a8ff");

  // zero brightness gives no light, and the old-headlamp path stays finite
  apply({ torch: { brightness: 0, flicker: 0 } });
  assert.equal(lightOutput({ ...base, needsSource: true, headlamp: true, active: activeLight(withLight("torch"))! }).intensity, 0);
  const zeroHeadlamp = lightOutput({ ...base, needsSource: false, headlamp: true, active: activeLight(withLight("torch"))! });
  assert.ok(Number.isFinite(zeroHeadlamp.intensity));
  assert.ok(Math.abs(zeroHeadlamp.intensity - 2.7) < 1e-9);

  // 200% moves twice as far as 100% (and 100% moves as before)
  apply({ torch: { flicker: 2 } });
  const doubled = lightOutput({ ...base, needsSource: true, headlamp: true, active: activeLight(withLight("torch"))! });
  resetActive();
  const normal = lightOutput({ ...base, needsSource: true, headlamp: true, active: activeLight(withLight("torch"))! });
  assert.ok(Math.hypot(...normal.offset) > 0);
  assert.ok(Math.hypot(...doubled.offset) > Math.hypot(...normal.offset) * 1.9);
}

console.log("lightSourceConfig ok");
