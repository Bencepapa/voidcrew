import assert from "node:assert/strict";
import { latestMapHead, mapUrlTarget } from "./mapUrlResolution";

const localId = "shared-local-copy";
const sharedId = "megosztott-bence-erdo";
const local = { id: localId };
const newest = { id: sharedId, revision: 4 };
const heads = [{ id: sharedId, revision: 1 }, newest, { id: sharedId, revision: 2 }, { id: localId, revision: 9 }];

assert.deepEqual(mapUrlTarget(localId, local, sharedId), { kind: "local", map: local });
const origin = mapUrlTarget(localId, undefined, sharedId);
assert.deepEqual(origin, { kind: "shared", id: sharedId });
assert.equal(origin.kind === "shared" && latestMapHead(heads, origin.id), newest);
const direct = mapUrlTarget(sharedId, undefined, undefined);
assert.deepEqual(direct, { kind: "shared", id: sharedId });
assert.equal(direct.kind === "shared" && latestMapHead(heads, direct.id), newest);
const missing = mapUrlTarget("missing", undefined, undefined);
assert.equal(missing.kind === "shared" && latestMapHead(heads, missing.id), undefined);
