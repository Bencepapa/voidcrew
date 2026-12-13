import assert from "node:assert/strict";
import { applyPropAppearance, propAppearance, readPropAppearance } from "./builtinPropAppearance";
import { overrideReferences } from "./builtinOverrideRefs";
import { readOperable } from "./operables";
import type { PropType } from "./props";
import { propSwitchSprite, readSwitchSprite, resolveSwitchSprite, switchSpriteIds } from "./switchSprite";

const off = "scifi_portrait_00000000-0000-0000-0000-000000000001";
const on = "scifi_decal_00000000-0000-0000-0000-000000000002";
const sprite = { mode: "sprite", off, on } as const;
const leverType: PropType = { kind: "operable", model: "lever", size: [1, 1, 1] };
const plateType: PropType = { ...leverType, model: "plate" };
assert.equal(readSwitchSprite({ mode: "bad", on }), undefined);
assert.deepEqual(readSwitchSprite({ mode: "sprite", on: "../broken" }), { mode: "sprite" });
assert.deepEqual(resolveSwitchSprite(undefined, { mode: "sprite", on }), { off: on, on });
assert.deepEqual(resolveSwitchSprite(sprite, { mode: "sprite", off: "override" }), { off: "override", on });
assert.equal(resolveSwitchSprite(sprite, { mode: "model" }), undefined);
assert.deepEqual(switchSpriteIds(resolveSwitchSprite({ mode: "sprite", off })), [off]);
assert.equal(propSwitchSprite(plateType, sprite), undefined);

const appearance = readPropAppearance({ switchSprite: sprite })!;
const lever = applyPropAppearance(leverType, appearance)!;
assert.deepEqual(propAppearance(lever).switchSprite, sprite);
assert.deepEqual(overrideReferences({ props: [{ id: "lever1", type: lever }] }).map(({ id }) => id), [off, on]);
assert.equal(propAppearance(applyPropAppearance(plateType, appearance)!).switchSprite, undefined);

assert.deepEqual(readOperable({ switchSprite: sprite })?.switchSprite, sprite);
