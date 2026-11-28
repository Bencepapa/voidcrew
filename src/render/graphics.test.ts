import assert from "node:assert/strict";
import { GRAPHICS_PRESETS, presetOf, resolveSavedGraphics } from "./graphics";
import { puddleSsrMode } from "./reflectionMode";

const defaults = GRAPHICS_PRESETS.High;
for (const [name, mode] of Object.entries({ Low: "off", Medium: "cubemap", High: "hybrid", Ultra: "hybrid" })) {
  const { reflectionMode, ...olderSave } = GRAPHICS_PRESETS[name];
  assert.equal(reflectionMode, mode);
  assert.equal(resolveSavedGraphics(olderSave, defaults).reflectionMode, mode);
  assert.equal(presetOf(GRAPHICS_PRESETS[name]), name);
}

const custom = resolveSavedGraphics({ ...defaults, reflectionMode: "cubemap" }, defaults);
assert.equal(custom.reflectionMode, "cubemap");
assert.equal(presetOf(custom), "Custom");
assert.equal(resolveSavedGraphics({ wallDetail: 48 }, defaults).reflectionMode, "hybrid");
assert.equal(resolveSavedGraphics({ wallDetail: 48 }, defaults).wallDetail, 48);
assert.equal(puddleSsrMode("off", "hybrid"), undefined);
assert.equal(puddleSsrMode("cubemap", null), undefined);
assert.equal(puddleSsrMode("hybrid", null), "hybrid");
assert.equal(puddleSsrMode("hybrid", "off"), undefined);
assert.equal(puddleSsrMode("cubemap", "only"), "only");
