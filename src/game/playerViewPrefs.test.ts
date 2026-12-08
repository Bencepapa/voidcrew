// Run: npx tsx src/game/playerViewPrefs.test.ts
import assert from "node:assert/strict";
import { parsePlayerView } from "./playerViewPrefs";

assert.deepEqual(parsePlayerView(null), {});
assert.deepEqual(parsePlayerView("broken"), {});
// known fields of the right type are kept, the rest dropped
assert.deepEqual(
  parsePlayerView(JSON.stringify({ brightness: 1.2, fov: "60", bobEnabled: false, gridMovement: 1, headlamp: true, viewDistance: null })),
  { brightness: 1.2, bobEnabled: false },
);
assert.deepEqual(parsePlayerView(JSON.stringify({ aoIntensity: Infinity, moveDurationMs: 300 })), { moveDurationMs: 300 });

console.log("playerViewPrefs: ok");
