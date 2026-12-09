import assert from "node:assert/strict";
import { mapDeletion } from "./mapManagerDeletion";
import { mapManagerRows } from "./mapManagerRows";
import { appendMapDeletion, currentMapTombstones, isMissingMapTombstoneView, readMapTombstones } from "./mapTombstoneStore";

const head = { id: "shared-map", revision: 1, title: "Hidden place – Test", saved_by: "owner" };
const body = { name: "Original legacy body", layout: ["#"] };
const revisions = [{ ...head, body, deleted: false }];
const conflict = new Error("duplicate revision");
const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const url = new URL(path, "http://mock");
  if (init?.method === "POST") {
    assert.equal(url.pathname, "/rest/v1/void_maps");
    const row = JSON.parse(String(init.body));
    assert.equal(row.world, "fantasy");
    assert.equal(row.id, head.id);
    if (revisions.some(previous => previous.revision === row.revision)) throw conflict;
    revisions.push({ ...row, saved_by: "another-editor" });
    return null as T;
  }
  assert.equal(url.searchParams.get("world"), "eq.fantasy");
  if (url.pathname === "/rest/v1/void_map_tombstones") {
    assert.equal(url.searchParams.get("offset"), "0");
    const latest = revisions.at(-1)!;
    return (latest.deleted ? [latest] : []) as T;
  }
  assert.equal(url.pathname, "/rest/v1/void_maps");
  assert.equal(url.searchParams.get("select"), "body");
  assert.equal(url.searchParams.get("id"), "eq.shared-map");
  return revisions.filter(row => `eq.${row.revision}` === url.searchParams.get("revision")) as T;
};

assert.deepEqual(await readMapTombstones(request, "fantasy"), []);
const tombstone = (await appendMapDeletion(request, "fantasy", head, true))!;
assert.equal(tombstone.revision, 2);
assert.deepEqual(revisions.map(row => [row.revision, row.deleted, row.body]), [[1, false, body], [2, true, body]]);
const deleted = await readMapTombstones(request, "fantasy");
assert.equal(deleted[0].saved_by, "another-editor");
const local = { id: head.id, place: "Local place", name: "Local copy", bundled: true, revision: 1, dirty: true };
const hidden = new Set(currentMapTombstones(deleted, [head]).keys());
assert.deepEqual(mapManagerRows([local], [head], local.id, "", "", hidden), []);
assert.deepEqual(mapManagerRows([{ ...local, id: "working-copy", origin: head }], [], local.id, "", "", hidden), []);
const [deletedRow] = mapManagerRows([], deleted, local.id, "", "");
assert.deepEqual(mapDeletion(deletedRow, new Map(), true, false), { kind: "restore", head: deleted[0] });
await assert.rejects(appendMapDeletion(request, "fantasy", head, true), error => error === conflict);
const restored = (await appendMapDeletion(request, "fantasy", tombstone, false))!;
assert.equal(restored.revision, 3);
assert.deepEqual(revisions.at(-1)?.body, body);
assert.equal(revisions.at(-1)?.deleted, false);
assert.deepEqual(await readMapTombstones(request, "fantasy"), []);
assert.equal(currentMapTombstones(deleted, [restored]).size, 0);
const [builtinRow] = mapManagerRows([local], [head], local.id, "", "");
assert.deepEqual(mapDeletion(builtinRow, new Map([[head.id, head]]), false, true), { kind: "delete", head });
assert.deepEqual(mapDeletion(builtinRow, new Map(), false, true), { kind: "disk", id: local.id });
assert.equal(mapDeletion(builtinRow, new Map(), false, false), undefined);
assert.equal(isMissingMapTombstoneView("PGRST205"), true);
assert.equal(isMissingMapTombstoneView("42P01"), true);
assert.equal(isMissingMapTombstoneView("42501"), false);
