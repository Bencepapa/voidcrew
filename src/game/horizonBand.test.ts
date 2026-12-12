import assert from "node:assert/strict";
import { readHorizonBand } from "./horizonBand";

const image = "fantasy_portrait_0b8c1f6e-1111-4222-8333-444455556666";
assert.equal(readHorizonBand(undefined), undefined);
assert.equal(readHorizonBand({ image: " " }), undefined);
assert.deepEqual(readHorizonBand({ image, offset: -50, repeats: 4.3, height: Infinity }), {
  image, mode: "panorama", height: 28, offset: -30, rotation: 0, repeats: 4,
});

console.log("horizonBand ok");
