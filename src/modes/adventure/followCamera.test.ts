// Run: npx tsx src/modes/adventure/followCamera.test.ts
import assert from "node:assert/strict";
import { bearingOf, followYaw } from "./followCamera";

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

near(bearingOf({ x: 0, z: 0 }, { x: 0, z: -1 }), 0);
near(bearingOf({ x: 0, z: 0 }, { x: 1, z: 0 }), Math.PI / 2);

const halfTan = 1;
const edge = Math.atan(0.5);
// inside the band: still
near(followYaw(0, 0.3, halfTan, 0.5), 0);
// past it: turns just far enough, either side
near(followYaw(0, 1, halfTan, 0.5), 1 - edge);
near(followYaw(0, -1, halfTan, 0.5), -(1 - edge));
// across north-south wrap it takes the short way
near(followYaw(Math.PI - 0.1, -Math.PI + 0.9, halfTan, 0.5), Math.PI - 0.1 + 1 - edge);

console.log("followCamera ok");
