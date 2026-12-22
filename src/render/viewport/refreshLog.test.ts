import assert from "node:assert/strict";
import { buildCauses, logRefresh, refreshDone, refreshEntries } from "./refreshLog";

const map = {}, base = { mapId: "crypt", map, settings: { wallHeight: 1, lodScale: 1 }, refresh: 3 };
assert.deepEqual(buildCauses(undefined, base, []), [{ kind: "map", id: "crypt" }]);
assert.deepEqual(buildCauses(base, { ...base, mapId: "hall", map: {} }, []), [{ kind: "map", id: "hall" }]);
assert.deepEqual(buildCauses(base, { ...base, map: {} }, []), [{ kind: "mapEdit" }]);
assert.deepEqual(buildCauses(base, { ...base, settings: { wallHeight: 1, lodScale: 2 } }, []), [{ kind: "setting", id: "lodScale" }]);
const door = { kind: "door", id: "gate" } as const;
assert.deepEqual(buildCauses(base, { ...base, refresh: 4 }, [door]), [door]);
// (a cause told for a refresh that is not in this build is not blamed)
assert.deepEqual(buildCauses(base, { ...base }, [door]), [{ kind: "other" }]);

const first = logRefresh(true, [door]);
for (let i = 0; i < 5; i++) logRefresh(false, []);
refreshDone(first, 1200);
assert.equal(refreshEntries().at(-1)!.ms, 1200);
logRefresh(false, []);
assert.equal(refreshEntries().length, 6);
refreshDone(first, 1);
assert.ok(refreshEntries().every(entry => entry.serial !== first));
