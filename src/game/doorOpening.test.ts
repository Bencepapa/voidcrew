import assert from "node:assert/strict";
import { findDoorOpening } from "./doorOpening";

const box = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0];
const near = (value: number, wanted: number) => assert.ok(Math.abs(value - wanted) < 0.03, `${value} is not about ${wanted}`);

// two posts and a lintel
const frame = [...box(-0.5, 0, -0.3, 1), ...box(0.3, 0, 0.5, 1), ...box(-0.5, 0.75, 0.5, 1)];
let opening = findDoorOpening(frame, 1)!;
near(opening.width, 0.6);
near(opening.height, 0.75);
// a doorstep, and a wall of another height
opening = findDoorOpening([...frame, ...box(-0.5, 0, 0.5, 0.05)].map((v, i) => i % 3 === 1 ? v * 1.5 : v), 1.5)!;
near(opening.width, 0.6);
near(opening.height, 0.75);
// a plain slab, a lone post, a post beside nothing: no doorway
assert.equal(findDoorOpening(box(-0.5, 0, 0.5, 1), 1), undefined);
assert.equal(findDoorOpening(box(-0.1, 0, 0.1, 1), 1), undefined);
assert.equal(findDoorOpening(box(-0.5, 0, -0.3, 1), 1), undefined);
assert.equal(findDoorOpening([], 1), undefined);
