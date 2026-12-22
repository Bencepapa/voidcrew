import assert from "node:assert/strict";
import type { EditTarget } from "./contracts";
import { createBehindPicker, objectKey, targetKey, thingsInLine } from "./pickKeys";

type Node = { userData: Record<string, unknown>; parent: Node | null };
const node = (userData: Record<string, unknown>, parent: Node | null = null): Node => ({ userData, parent });
assert.equal(objectKey(node({}, node({ propIndex: 0 }))), "prop:0");
assert.equal(objectKey(node({}, node({ doorCell: { x: 5, y: 3 } }))), "door:5,3");
assert.equal(objectKey(node({})), undefined);

const cell = { x: 1, y: 1 };
const web: EditTarget = { kind: "floor", cell, prop: 9 }, npc: EditTarget = { kind: "floor", cell, actor: 2 }, door: EditTarget = { kind: "floor", cell, door: { x: 5, y: 3 } };
const wall: EditTarget = { kind: "wall", cell };
assert.equal(targetKey(door), "door:5,3");
assert.equal(targetKey(wall), undefined);
const line = [web, npc, door, wall, { kind: "floor", cell, prop: 1 } as EditTarget];
const look = (past: ReadonlySet<string>) => line.find(target => !past.has(targetKey(target) ?? "")) ?? null;
// (nothing behind a wall)
const things = thingsInLine(look);
assert.deepEqual(things, [web, npc, door]);

const behind = createBehindPicker();
assert.equal(behind.pick(100, 100, things), npc);
assert.equal(behind.pick(102, 100, things), door);
assert.equal(behind.pick(102, 101, things), web);
// another spot: from the nearest
assert.equal(behind.pick(300, 100, things), npc);
// after a plain click that went past the web to the NPC: what is behind the NPC
behind.picked(400, 100, npc);
assert.equal(behind.pick(400, 100, things), door);
// one thing alone is the one picked; none: none
assert.equal(behind.pick(500, 100, [door]), door);
assert.equal(behind.pick(600, 100, []), undefined);
