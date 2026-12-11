import assert from "node:assert/strict";
import { applyPropAppearance, propAppearance, readPropAppearance } from "./builtinPropAppearance";
import { readFloorOperableAppearance, resolveFloorOperableAppearance } from "./floorOperableAppearance";
import { readOperable } from "./operables";
import type { PropType } from "./props";

assert.deepEqual(resolveFloorOperableAppearance("plate"), {
  look: "floor", texture: undefined, gap: 1, sink: 3, sinkMs: 150,
  plateStyle: "sunken", plateShape: "square", plateHeight: 5,
});
assert.equal(resolveFloorOperableAppearance("trapcell").gap, 0);
assert.equal(readFloorOperableAppearance({ look: "sprite", texture: "../stone", sink: NaN, sinkMs: Infinity }), undefined);
assert.equal(readFloorOperableAppearance([]), undefined);
assert.deepEqual(readFloorOperableAppearance({ texture: " floor1 ", look: "box", gap: -1, sink: 999, sinkMs: 0 }), {
  texture: "floor1", look: "box", gap: 0, sink: 50, sinkMs: 0,
});

const defaults = { look: "box", texture: "fantasyfloor1", gap: 2, sink: 7, sinkMs: 300 } as const;
const override = { look: "floor", gap: 0, sink: 0 } as const;
assert.deepEqual(resolveFloorOperableAppearance("plate", defaults, override), {
  look: "floor", texture: "fantasyfloor1", gap: 0, sink: 0, sinkMs: 300,
  plateStyle: "sunken", plateShape: "square", plateHeight: 5,
});
assert.deepEqual(readOperable({ plateStyle: "raised", plateShape: "round", plateHeight: 999 }), {
  plateStyle: "raised", plateShape: "round", plateHeight: 50,
});
assert.equal(readFloorOperableAppearance({ plateStyle: "unknown", plateShape: "triangle", plateHeight: Infinity }), undefined);
assert.equal(resolveFloorOperableAppearance("trapcell", { plateShape: "round" }).plateShape, "square");
assert.deepEqual(readOperable({ ...override, hold: false }), { ...override, hold: false });
assert.deepEqual(readOperable({ look: "invalid", texture: "", delay: 4 }), { delay: 4 });

const appearance = readPropAppearance({ floorAppearance: defaults })!;
const plate: PropType = { kind: "operable", model: "plate", size: [0.62, 0.05, 0.62] };
const lever: PropType = { kind: "operable", model: "lever", size: [0.16, 0.3, 0.1] };
const updated = applyPropAppearance(plate, appearance)!;
assert.deepEqual(propAppearance(updated), appearance);
assert.deepEqual(applyPropAppearance(plate, {}), plate);
assert.deepEqual(applyPropAppearance(lever, appearance), lever);
