import assert from "node:assert/strict";
import { fencePerformanceFixture } from "./fence-performance-fixture.mjs";

const map = fencePerformanceFixture();
assert.equal(map.layout.length, 64);
assert(map.layout.every(row => row.length === 64));
assert.equal(map.props.length, 1140);
assert.equal(new Set(map.props.map(prop => `${prop.x},${prop.y}`)).size, map.props.length);
assert(map.props.every(prop => prop.x !== map.start.x && map.layout[prop.y][prop.x] === "."));
assert.deepEqual(new Set(map.props.map(prop => prop.prop)), new Set(["fence_block", "fence_mid", "fence_edge"]));
assert(map.props.some(prop => prop.fence?.cross));
assert(map.props.some(prop => prop.fence?.layers > 3));
