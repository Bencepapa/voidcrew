import assert from "node:assert/strict";
import { cleanRenderLook, editRender, mapGlowStrength, renderChanges, renderDefaults, SMOKE_STYLES } from "./renderLook";

const defaults = { roughness: 0.5, pointLightIntensity: 2, headlamp: false };
assert.deepEqual(editRender(undefined, defaults, { ...defaults, roughness: 0.8 }, defaults), { roughness: 0.8 });
// untouched keys of the block stay, whatever the viewer has
assert.deepEqual(editRender({ headlamp: true }, defaults, { ...defaults, pointLightIntensity: 3 }, defaults), { headlamp: true, pointLightIntensity: 3 });
assert.equal(editRender({ roughness: 0.8 }, { ...defaults, roughness: 0.8 }, defaults, defaults), undefined);
assert.deepEqual(renderChanges({ roughness: 0.8, headlamp: true }, { headlamp: true }, defaults), { roughness: 0.5 });
assert.deepEqual(renderChanges(undefined, { pointLightIntensity: 3 }, defaults), { pointLightIntensity: 3 });

const authored = {
  probeReflections: true, probeReflectionStrength: 0.6, probeReflectionDensity: 2,
  fov: 66, fisheye: 0.7, moveDurationMs: 0, eyeHeight: 0.6, cameraPullback: 0.2,
  smokeStyle: "paintedFewAnimated", smokeWalls: false, smokeProps: false, smokeActors: false, bloom: false,
} as const;
assert.deepEqual(cleanRenderLook({ ...authored, unknown: true }), authored);
assert.deepEqual(renderDefaults(authored), authored);
assert.deepEqual(editRender(undefined, {}, authored, {}), authored);
assert.deepEqual(renderChanges(undefined, authored, {}), authored);
for (const style of SMOKE_STYLES) assert.deepEqual(cleanRenderLook({ smokeStyle: style }), { smokeStyle: style });
assert.deepEqual(cleanRenderLook({
  probeReflections: "true", probeReflectionStrength: -1, probeReflectionDensity: 2.7,
  fov: 400, fisheye: 9, moveDurationMs: 3000, eyeHeight: 0, cameraPullback: 1,
  smokeStyle: "unknown", smokeWalls: 1, smokeProps: null, smokeActors: "false",
}), {
  probeReflectionStrength: 0, probeReflectionDensity: 3,
  fov: 100, fisheye: 8, moveDurationMs: 2000, eyeHeight: 0.1, cameraPullback: 0.49,
});
assert.equal(cleanRenderLook({ fov: Infinity, eyeHeight: NaN, bloom: 1 }), undefined);
const cameraDefaults = { fov: 72, moveDurationMs: 220 };
const reset = renderChanges(authored, undefined, cameraDefaults);
assert.equal(reset.fov, cameraDefaults.fov);
assert.equal(reset.moveDurationMs, cameraDefaults.moveDurationMs);
assert.equal(reset.bloom, undefined);
assert.ok(Object.hasOwn(renderChanges(authored, undefined, {}), "bloom"));

assert.equal(mapGlowStrength({}), 0);
assert.equal(mapGlowStrength({ glowStrength: 0 }), 0);
assert.equal(mapGlowStrength({ glowStrength: 0.8 }), 0.8);
assert.equal(mapGlowStrength({ bloom: false, glowStrength: 0.8 }), 0);
assert.equal(mapGlowStrength({ bloom: true, glowStrength: 0.8 }), 0.8);

assert.equal(cleanRenderLook({ horizon: "auto" }), undefined);
assert.equal(editRender({ horizon: "fog" }, { horizon: "fog" }, { horizon: undefined }, {}), undefined);
