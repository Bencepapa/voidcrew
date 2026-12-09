import assert from "node:assert/strict";
import { GRAPHICS_PRESETS, presetOf, resolveSavedGraphics } from "./graphics";
import { puddleSsrMode, surfaceSsrScope } from "./reflectionMode";

const defaults = GRAPHICS_PRESETS.High;
for (const [name, mode] of Object.entries({ Low: "off", Medium: "cubemap", High: "hybrid", Ultra: "hybrid" })) {
  const { reflectionMode, surfaceSsr, ...olderSave } = GRAPHICS_PRESETS[name];
  assert.equal(reflectionMode, mode);
  assert.equal(surfaceSsr, name === "High" || name === "Ultra");
  assert.equal(resolveSavedGraphics(olderSave, defaults).reflectionMode, mode);
  assert.equal(resolveSavedGraphics(olderSave, defaults).surfaceSsr, surfaceSsr);
  assert.equal(presetOf(GRAPHICS_PRESETS[name]), name);
}

const custom = resolveSavedGraphics({ ...defaults, reflectionMode: "cubemap" }, defaults);
assert.equal(custom.reflectionMode, "cubemap");
assert.equal(presetOf(custom), "Custom");
assert.equal(resolveSavedGraphics({ wallDetail: 48 }, defaults).reflectionMode, "hybrid");
assert.equal(resolveSavedGraphics({ wallDetail: 48 }, defaults).wallDetail, 48);
assert.equal(resolveSavedGraphics({ wallDetail: 48 }, defaults).surfaceSsr, false);
const disabled = resolveSavedGraphics({ ...defaults, surfaceSsr: false }, defaults);
assert.equal(disabled.surfaceSsr, false);
assert.equal(presetOf(disabled), "Custom");
for (const name of Object.keys(GRAPHICS_PRESETS)) assert.equal(GRAPHICS_PRESETS[name].sunBeamMode, "raymarch");
assert.equal(resolveSavedGraphics({ wallDetail: 48 }, defaults).sunBeamMode, "raymarch");
assert.equal(resolveSavedGraphics({ ...defaults, sunBeamMode: "slices" }, defaults).sunBeamMode, "slices");
assert.equal(resolveSavedGraphics({ ...defaults, sunBeamMode: "bogus" as never }, defaults).sunBeamMode, "raymarch");
assert.equal(presetOf(resolveSavedGraphics({ ...defaults, sunBeamMode: "slices" }, defaults)), "Custom");
assert.equal(puddleSsrMode("off", "hybrid"), undefined);
assert.equal(puddleSsrMode("cubemap", null), undefined);
assert.equal(puddleSsrMode("hybrid", null), "hybrid");
assert.equal(puddleSsrMode("hybrid", "off"), undefined);
assert.equal(puddleSsrMode("cubemap", "only"), "only");
assert.equal(surfaceSsrScope("off", true, "wall"), undefined);
assert.equal(surfaceSsrScope("cubemap", true, null), "all");
assert.equal(surfaceSsrScope("hybrid", false, null), undefined);
assert.equal(surfaceSsrScope("hybrid", false, "wall"), "wall");
assert.equal(surfaceSsrScope("hybrid", true, "off"), undefined);
