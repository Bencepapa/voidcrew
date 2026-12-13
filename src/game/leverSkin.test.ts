import assert from "node:assert/strict";
import { applyPropAppearance, propAppearance, propAppearanceTextureIds, readPropAppearance } from "./builtinPropAppearance";
import { leverSkinTextures, readLeverSkin } from "./leverSkin";
import type { PropType } from "./props";

const lever: PropType = { kind: "operable", model: "lever", size: [1, 1, 1] };
assert.deepEqual(readLeverSkin({ off: " brass ", on: 0 }), { off: "brass" });
assert.equal(readLeverSkin({ off: " " }), undefined);
assert.deepEqual(leverSkinTextures({ off: "brass", on: "brass" }), ["brass"]);
const appearance = readPropAppearance({ leverSkin: { off: "brass", on: "steel" } })!;
const skinned = applyPropAppearance(lever, appearance)!;
assert.deepEqual(propAppearance(skinned), appearance);
assert.deepEqual(propAppearanceTextureIds(skinned), ["brass", "steel"]);
assert.deepEqual(applyPropAppearance(skinned, {}), lever);
assert.deepEqual(applyPropAppearance({ ...lever, model: "button" }, appearance), { ...lever, model: "button" });
