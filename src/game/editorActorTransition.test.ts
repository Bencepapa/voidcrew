import assert from "node:assert/strict";
import type { ActorState } from "./actors";
import { carryEditorActors } from "./editorActorTransition";
import type { GameMap } from "./types";

const hidden = { actor: "hidden" };
const visible = { actor: "visible" };
const played = { actors: [visible] } as GameMap;
const editor = { actors: [hidden, visible] } as GameMap;
const fresh = { id: 1, hp: 10, cell: { x: 1, y: 1 }, diedAt: null } as ActorState;
const dead = { ...fresh, id: 0, hp: 0, cell: { x: 2, y: 1 }, diedAt: 50 };
const spawn = { ...fresh, id: 1000, spawnOf: 0 };
const editorOnly = { ...fresh, id: 0, ghost: true };

const entered = carryEditorActors(played, editor, [dead, spawn], [editorOnly, fresh], new Map([[0, 100]]), true);
assert.deepEqual(entered.actors, [editorOnly, { ...dead, id: 1 }, { ...spawn, spawnOf: 1 }]);
assert.deepEqual(entered.arrivals, new Map([[1, 100]]));

const left = carryEditorActors(editor, played, entered.actors, [{ ...fresh, id: 0 }], entered.arrivals, false);
assert.deepEqual(left.actors, [dead, spawn]);
assert.deepEqual(left.arrivals, new Map([[0, 100]]));
