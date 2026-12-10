import assert from "node:assert/strict";
import { mapGlowStrength } from "../game/renderLook";
import { effectiveSettings, type EffectiveInput } from "./effectiveSettings";

const on: EffectiveInput = {
  sunBeams: true, playerSunBeams: true, bobEnabled: true, playerBob: 1, bloom: undefined, deviceBloom: true,
  glowStrength: 0.5, playerBloom: 1, probeReflections: true, reflectionMode: "hybrid", surfaceSsr: true, bakedLights: true, fisheye: 0,
};
const eff = (patch: Partial<EffectiveInput>, lens?: number) => effectiveSettings({ ...on, ...patch }, lens);

assert.deepEqual(eff({}), on);
// the player cannot switch on what the map leaves off, nor the map what the player switched off
assert.equal(eff({ sunBeams: false }).sunBeams, false);
assert.equal(eff({ playerSunBeams: false }).sunBeams, false);
assert.equal(eff({ bobEnabled: false }).bobEnabled, false);
assert.equal(eff({ playerBob: 0 }).bobEnabled, false);
assert.equal(eff({ reflectionMode: "off" }).probeReflections, false);
assert.equal(eff({ bakedLights: false }).probeReflections, false);
assert.equal(eff({ probeReflections: false }).probeReflections, false);
// bloom: the device's switch and the player's strength over the map's
assert.equal(mapGlowStrength(eff({ deviceBloom: false, bloom: true })), 0);
assert.equal(mapGlowStrength(eff({ playerBloom: 2 })), 1);
assert.equal(mapGlowStrength(eff({ bloom: false })), 0);
// the player's lens adds to the map's
assert.equal(eff({}, 0.5).fisheye, 0.5);
assert.equal(eff({ fisheye: 0.125 }, 0.5).fisheye, 1.5);
