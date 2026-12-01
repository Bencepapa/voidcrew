import assert from "node:assert/strict";
import { readReliefSeamSettings } from "./reliefSeamSettings";

assert.deepEqual(readReliefSeamSettings({}), {});
assert.deepEqual(readReliefSeamSettings({ reliefSeamWidth: 0, reliefSeamDepth: "flat" }), { reliefSeamWidth: 0, reliefSeamDepth: "flat" });
assert.deepEqual(readReliefSeamSettings({ reliefSeamWidth: 2, reliefSeamDepth: "average" }), { reliefSeamWidth: 0.3, reliefSeamDepth: "average" });
assert.deepEqual(readReliefSeamSettings({ reliefSeamWidth: 0.3, reliefSeamDepth: "average" }), { reliefSeamWidth: 0.3, reliefSeamDepth: "average" });
assert.deepEqual(readReliefSeamSettings({ reliefSeamWidth: Infinity, reliefSeamDepth: "unknown" }), {});
