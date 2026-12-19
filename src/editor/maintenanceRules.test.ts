import assert from "node:assert/strict";
import { isStoreWrite, readMaintenance } from "./maintenanceRules";

assert.equal(isStoreWrite("/rest/v1/void_maps", "POST"), true);
assert.equal(isStoreWrite("/storage/v1/object/void-textures/a.png", "POST"), true);
assert.equal(isStoreWrite("/storage/v1/object/void-textures", "DELETE"), true);
assert.equal(isStoreWrite("/rest/v1/void_map_heads?select=id"), false);
assert.equal(isStoreWrite("/storage/v1/object/list/void-textures", "POST"), false);
assert.equal(isStoreWrite("/auth/v1/token?grant_type=password", "POST"), false);

assert.equal(readMaintenance('{"on": true}'), true);
assert.equal(readMaintenance('\uFEFF{"on": true}'), true);
assert.equal(readMaintenance('{"on": false}'), false);
assert.equal(readMaintenance('{"on": "true"}'), false);
assert.equal(readMaintenance("<!doctype html>"), false);
