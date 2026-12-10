import assert from "node:assert/strict";
import { effectiveReflectionModes } from "./reflectionMode";

const hybrid = { reflectionMode: "hybrid", surfaceSsr: true } as const;
assert.deepEqual(effectiveReflectionModes({}, false, hybrid), {
  probe: false, roomForMap: false, roomCapture: false, puddleSsr: "hybrid", surfaceSsr: undefined,
});
assert.equal(effectiveReflectionModes({}, true, hybrid).roomCapture, true);
assert.equal(effectiveReflectionModes({ roomReflections: true }, false, hybrid).roomCapture, true);
assert.deepEqual(effectiveReflectionModes({ roomReflections: false, surfaceSsr: true }, true, hybrid), {
  probe: false, roomForMap: false, roomCapture: false, puddleSsr: "hybrid", surfaceSsr: "wallsAndFloors",
});
assert.deepEqual(effectiveReflectionModes({ roomReflections: true, surfaceSsr: true }, true, { ...hybrid, reflectionMode: "off" }), {
  probe: false, roomForMap: true, roomCapture: false, puddleSsr: undefined, surfaceSsr: undefined,
});
assert.equal(effectiveReflectionModes({ surfaceSsr: true }, true, { ...hybrid, surfaceSsr: false }, null, "wall").surfaceSsr, undefined);
assert.equal(effectiveReflectionModes({ surfaceSsr: true }, false, hybrid, "off", "wall").surfaceSsr, "wall");
assert.equal(effectiveReflectionModes({}, true, hybrid, null, "all").surfaceSsr, undefined);
assert.equal(effectiveReflectionModes({}, true, { ...hybrid, reflectionMode: "cubemap" }).puddleSsr, undefined);
