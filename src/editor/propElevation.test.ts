import assert from "node:assert/strict";
import { nudgePropElevation, PROP_ELEVATION_FINE_STEP, PROP_ELEVATION_STEP } from "./propElevation";

let elevation = 0;
for (let i = 0; i < 4; i++) elevation = nudgePropElevation(elevation, -PROP_ELEVATION_FINE_STEP);
assert.equal(elevation, -0.02);
assert.equal(nudgePropElevation(elevation, PROP_ELEVATION_FINE_STEP), -0.015);
assert.equal(nudgePropElevation(0, -PROP_ELEVATION_STEP), -0.05);
assert.equal(nudgePropElevation(-0.5, -PROP_ELEVATION_FINE_STEP), -0.5);
assert.equal(nudgePropElevation(0.9, PROP_ELEVATION_STEP, 0.925), 0.925);
