// Portable light sources (pure rules, no UI, no storage - see lightSourceStore.ts
// for the run's live burn and frameLoop.ts for the light it gives): one source
// at a time sits in the party's light slot (inventory.ts's lightCrewId). A
// torch burns fuel on its own slot; a lantern stays and burns a candle from
// the backpack, showing 0 while no candle is left. Fuel is in game ms (Slot.fuel),
// so it only burns while the light is on and the game clock is not paused.

import { handsOf, lightCrewId, type Inventory, type Slot } from "./inventory";
import { WISP_BOTTLE } from "./wisp";
import { DEFAULT_LIGHT_SETTINGS, getActiveLightSettings } from "./lightSourceConfig";

export type LightKind = "torch" | "lantern" | "wisp" | "spell";

export interface LightSourceDef {
  // the item that gives the light (none for the spell)
  item?: string;
  // fraction of the map's point light intensity
  brightness: number;
  range: number;
  color: string;
  durationMs: number;
  effect: LightKind;
}

const defaults = DEFAULT_LIGHT_SETTINGS;

export const TORCH_BURN_MS = defaults.torch.burnMinutes * 60 * 1000;
export const CANDLE_BURN_MS = defaults.lantern.burnMinutes * 60 * 1000;
export const WISP_BOTTLE_BURN_MS = defaults.wisp.burnMinutes * 60 * 1000;
export const LIGHT_SPELL_MS = defaults.spell.burnMinutes * 60 * 1000;

export const LIGHT_SOURCES: Record<LightKind, LightSourceDef> = {
  torch: { item: "torch", brightness: defaults.torch.brightness, range: defaults.torch.range, color: defaults.torch.color, durationMs: TORCH_BURN_MS, effect: "torch" },
  lantern: { item: "lantern", brightness: defaults.lantern.brightness, range: defaults.lantern.range, color: defaults.lantern.color, durationMs: CANDLE_BURN_MS, effect: "lantern" },
  wisp: { item: WISP_BOTTLE, brightness: defaults.wisp.brightness, range: defaults.wisp.range, color: defaults.wisp.color, durationMs: WISP_BOTTLE_BURN_MS, effect: "wisp" },
  spell: { brightness: defaults.spell.brightness, range: defaults.spell.range, color: defaults.spell.color, durationMs: LIGHT_SPELL_MS, effect: "spell" },
};

// The definition the game uses now (defaults overlaid with the active settings).
function currentDef(kind: LightKind): LightSourceDef {
  const base = LIGHT_SOURCES[kind];
  const setting = getActiveLightSettings()[kind];
  return {
    ...base,
    brightness: setting.brightness,
    range: setting.range,
    color: setting.color,
    durationMs: Math.round(setting.burnMinutes * 60_000),
  };
}

/** How long a newly lit source of this kind burns (ms of game time). */
export const lightSourceDuration = (kind: LightKind): number => currentDef(kind).durationMs;

export const CANDLE_ITEM = "candle";

// whether an item is a source that goes in the light slot (the candle is fuel kept in the backpack)
export const isLightSlotItem = (item: string): boolean => item === "torch" || item === "lantern" || item === WISP_BOTTLE;

export const lightSlotOf = (inv: Inventory): Slot | null => handsOf(inv, lightCrewId)[0];

const findCandle = (inv: Inventory): { index: number; cell: Slot } | null => {
  for (let i = 0; i < inv.pack.length; i++) {
    const cell = inv.pack[i];
    if (cell?.item === CANDLE_ITEM && cell.qty > 0) return { index: i, cell };
  }
  return null;
};

export interface ActiveLight {
  kind: LightKind;
  def: LightSourceDef;
  remainingMs: number;
  durationMs: number;
  // a candle is ready in the backpack but has not been put in the lantern yet
  needsCandle: boolean;
}

// the light the party has now (null: none, or a lantern without a candle). An
// active light spell overrides the light slot: the torch or candle waits meanwhile.
export function activeLight(inv: Inventory, spellRemainingMs = 0): ActiveLight | null {
  if (spellRemainingMs > 0) {
    const def = currentDef("spell");
    return { kind: "spell", def, remainingMs: Math.min(spellRemainingMs, def.durationMs), durationMs: def.durationMs, needsCandle: false };
  }
  const slot = lightSlotOf(inv);
  if (!slot) return null;
  if (slot.item === "torch") {
    const def = currentDef("torch");
    // a fuel value from a longer (earlier) duration is clamped to the new one
    return { kind: "torch", def, remainingMs: Math.max(0, Math.min(slot.fuel ?? def.durationMs, def.durationMs)), durationMs: def.durationMs, needsCandle: false };
  }
  if (slot.item === "lantern") {
    const def = currentDef("lantern");
    if (slot.fuel !== undefined && slot.fuel > 0) {
      return { kind: "lantern", def, remainingMs: Math.max(0, Math.min(slot.fuel, def.durationMs)), durationMs: def.durationMs, needsCandle: false };
    }
    if (findCandle(inv)) {
      return { kind: "lantern", def, remainingMs: def.durationMs, durationMs: def.durationMs, needsCandle: true };
    }
  }
  if (slot.item === WISP_BOTTLE) {
    const def = currentDef("wisp");
    return { kind: "wisp", def, remainingMs: Math.max(0, Math.min(slot.fuel ?? def.durationMs, def.durationMs)), durationMs: def.durationMs, needsCandle: false };
  }
  return null;
}

export const lightFraction = (light: ActiveLight | null): number => {
  if (!light || light.durationMs <= 0) return 0;
  return Math.max(0, Math.min(1, light.remainingMs / light.durationMs));
};

const setLightSlot = (inv: Inventory, slot: Slot | null): Inventory => ({
  ...inv,
  hands: { ...inv.hands, [lightCrewId]: [slot, null] },
});

const withoutFuel = (slot: Slot): Slot => {
  const rest: Slot = { item: slot.item, qty: slot.qty };
  if (slot.uid !== undefined) rest.uid = slot.uid;
  return rest;
};

// Burns the light source for `dtMs` of game time. A burnt-out torch is removed
// from the light slot (never replaced); a lantern stays and loses its candle,
// then takes the next candle from the backpack when there is one. While a light
// spell is active it overrides the slot: nothing burns.
export function burnLight(inv: Inventory, dtMs: number, spellRemainingMs = 0): { inv: Inventory; changed: boolean } {
  const ms = Math.max(0, dtMs);
  if (ms <= 0 || spellRemainingMs > 0) return { inv, changed: false };
  const slot = lightSlotOf(inv);
  if (!slot) return { inv, changed: false };

  if (slot.item === "torch") {
    const duration = currentDef("torch").durationMs;
    const remaining = Math.min(slot.fuel ?? duration, duration) - ms;
    if (remaining <= 0) return { inv: setLightSlot(inv, null), changed: true };
    return { inv: setLightSlot(inv, { ...slot, fuel: Math.round(remaining) }), changed: true };
  }

  if (slot.item === "lantern") {
    const duration = currentDef("lantern").durationMs;
    let base = inv;
    let lantern: Slot = slot;
    if (lantern.fuel === undefined || lantern.fuel <= 0) {
      const candle = findCandle(base);
      if (!candle) {
        if (lantern.fuel !== undefined) return { inv: setLightSlot(base, withoutFuel(lantern)), changed: true };
        return { inv, changed: false };
      }
      const pack = base.pack.slice();
      pack[candle.index] = candle.cell.qty > 1 ? { ...candle.cell, qty: candle.cell.qty - 1 } : null;
      base = { ...base, pack };
      lantern = { item: lantern.item, qty: lantern.qty, fuel: duration };
    }
    const remaining = Math.min(lantern.fuel ?? duration, duration) - ms;
    if (remaining <= 0) return { inv: setLightSlot(base, withoutFuel(lantern)), changed: true };
    return { inv: setLightSlot(base, { ...lantern, fuel: Math.round(remaining) }), changed: true };
  }

  if (slot.item === WISP_BOTTLE) {
    const duration = currentDef("wisp").durationMs;
    const remaining = Math.min(slot.fuel ?? duration, duration) - ms;
    if (remaining <= 0) return { inv: setLightSlot(inv, { item: "empty_bottle", qty: 1 }), changed: true };
    return { inv: setLightSlot(inv, { ...slot, fuel: Math.round(remaining) }), changed: true };
  }

  return { inv, changed: false };
}

export interface LightOutput {
  intensity: number;
  color: string;
  range: number;
  offset: [number, number, number];
  // sideways from the way the party faces
  side?: number;
}

export interface LightOutputInput {
  // the map's "light needs a source" switch (renderLook.ts)
  needsSource: boolean;
  // the light is switched on (the L key / the map's headlamp setting)
  headlamp: boolean;
  pointLightIntensity: number;
  headlampColor: string;
  // the party glows faintly by itself and has no headlamp (the fantasy world)
  ownGlow?: boolean;
  active: ActiveLight | null;
  // real time in ms for the flicker
  nowMs: number;
  moving?: boolean;
  // how much a hanging light still swings (0..1)
  sway?: number;
}

// A source's movement this frame: the brightness multiplier (flicker or pulse
// and the low-fuel fade) and the offset of the light. `strength` scales the
// flicker/pulse and the movement (1 is the original motion, 0 holds it still).
function sourceMotion(kind: LightKind, now: number, fade: number, strength: number, sway: number): { factor: number; offset: [number, number, number]; side?: number } {
  if (kind === "spell") {
    // a slow, gentle pulse and a calm float, never a flicker
    const pulse = 1 + 0.05 * strength * Math.sin(now / 900);
    return {
      factor: pulse * fade,
      offset: [
        0.03 * strength * Math.sin(now / 1700),
        0.02 * strength * Math.sin(now / 2300 + 0.8),
        0.03 * strength * Math.cos(now / 1900),
      ],
    };
  }
  if (kind === "wisp") {
    // the bottled wisp: pale blue, barely pulsing (no jitter)
    const pulse = 1 + 0.04 * strength * Math.sin(now / 1200);
    return { factor: pulse * fade, offset: [0, 0, 0] };
  }
  if (kind === "torch") {
    // strong flicker, and the light jumps a little
    const flicker = 1 + strength * (0.18 * Math.sin(now / 47) + 0.12 * Math.sin(now / 23 + 1.7) + 0.06 * Math.sin(now / 11 + 0.4));
    const offset: [number, number, number] = [
      strength * (0.035 * Math.sin(now / 53) + 0.018 * Math.sin(now / 19 + 0.7)),
      strength * (0.022 * Math.sin(now / 41 + 1.1) + 0.012 * Math.sin(now / 17)),
      strength * (0.035 * Math.cos(now / 61) + 0.018 * Math.cos(now / 23 + 0.3)),
    ];
    return { factor: flicker * fade, offset };
  }
  // the lantern hangs from a hand: low, its flame trembling, and it swings like a pendulum while the party
  // walks (`sway`, 0..1, dies away after they stop - see frameLoop.ts)
  const flicker = 1 + strength * (0.05 * Math.sin(now / 90) + 0.03 * Math.sin(now / 43 + 0.8));
  const offset: [number, number, number] = [
    0.008 * strength * Math.sin(now / 37),
    -0.25 + sway * 0.07 * Math.abs(Math.cos(now / 260)) * strength + 0.006 * strength * Math.sin(now / 61),
    0.006 * strength * Math.cos(now / 29),
  ];
  return {
    factor: flicker * fade,
    offset,
    // how far the light swings to the party's side (cells)
    side: 0.3 * sway * strength * Math.sin(now / 260),
  };
}

// The source's light for this frame. `useBrightness` is false when the map
// does not need a source: the old headlamp keeps its own strength and only the
// source's colour and movement show.
function sourceLight(input: LightOutputInput, active: ActiveLight, useBrightness: boolean): LightOutput {
  const strength = getActiveLightSettings()[active.kind].flicker;
  const now = input.nowMs;
  const fraction = lightFraction(active);
  let fade: number;
  if (active.kind === "spell") {
    // the last 20%: fades away smoothly
    fade = fraction < 0.2 ? fraction / 0.2 : 1;
  } else {
    // the last 20%: fades and stutters
    const low = fraction < 0.2 ? fraction / 0.2 : 1;
    const stutter = 1 - (1 - low) * 0.45 * (0.5 + 0.5 * Math.sin(now / 31));
    fade = low * stutter;
  }
  const sway = input.sway ?? (input.moving ? 1 : 0);
  const motion = sourceMotion(active.kind, now, fade, strength, sway);
  const brightness = useBrightness ? active.def.brightness : 1;
  return {
    intensity: input.pointLightIntensity * brightness * motion.factor,
    color: active.def.color,
    range: active.def.range,
    offset: motion.offset,
    ...(motion.side === undefined ? {} : { side: motion.side }),
  };
}

// the fantasy party's own faint bluish glow, with nothing lit: it shows a cell or two around it
export const OWN_GLOW = { intensity: 0.9, color: "#6f8fd8", range: 2.6 };
// (a map may have turned the party's light right down: a lantern or a torch still lights)
const SOURCE_MIN_INTENSITY = 1.6;

// What the party's point light should be this frame. With the map switch off
// this is the old headlamp exactly (an active spell only changes its colour and
// glow); with it on the source picks the colour, reach, brightness and movement
// (headlampColor is ignored).
export function lightOutput(input: LightOutputInput): LightOutput {
  const active = input.active;
  // (with a faint glow of its own the party has no headlamp: a lit source, else the glow)
  if (input.ownGlow) {
    if (!input.headlamp || !active || active.remainingMs <= 0) return { ...OWN_GLOW, offset: [0, 0, 0] };
    return sourceLight({ ...input, pointLightIntensity: Math.max(input.pointLightIntensity, SOURCE_MIN_INTENSITY) }, active, true);
  }
  const spell = active?.kind === "spell" && active.remainingMs > 0 ? active : null;
  if (!input.needsSource) {
    if (input.headlamp && spell) {
      return { ...sourceLight(input, spell, false), range: 8 };
    }
    // an equipped source shows its own colour and movement here too, at the headlamp's strength and reach
    if (input.headlamp && active && active.remainingMs > 0) {
      return { ...sourceLight(input, active, false), range: 8 };
    }
    return {
      intensity: input.headlamp ? input.pointLightIntensity : 0,
      color: input.headlampColor,
      range: 8,
      offset: [0, 0, 0],
    };
  }
  if (!input.headlamp || !active || active.remainingMs <= 0) {
    return { intensity: 0, color: active?.def.color ?? input.headlampColor, range: active?.def.range ?? 8, offset: [0, 0, 0] };
  }
  return sourceLight(input, active, true);
}
