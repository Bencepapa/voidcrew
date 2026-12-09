import assert from "node:assert/strict";
import { editRender, renderChanges } from "./renderLook";

const defaults = { roughness: 0.5, pointLightIntensity: 2, headlamp: false };
assert.deepEqual(editRender(undefined, defaults, { ...defaults, roughness: 0.8 }, defaults), { roughness: 0.8 });
// untouched keys of the block stay, whatever the viewer has
assert.deepEqual(editRender({ headlamp: true }, defaults, { ...defaults, pointLightIntensity: 3 }, defaults), { headlamp: true, pointLightIntensity: 3 });
assert.equal(editRender({ roughness: 0.8 }, { ...defaults, roughness: 0.8 }, defaults, defaults), undefined);
assert.deepEqual(renderChanges({ roughness: 0.8, headlamp: true }, { headlamp: true }, defaults), { roughness: 0.5 });
assert.deepEqual(renderChanges(undefined, { pointLightIntensity: 3 }, defaults), { pointLightIntensity: 3 });
