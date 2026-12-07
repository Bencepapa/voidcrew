import assert from "node:assert/strict";
import { LIGHTNING_MAX_ELEVATION, LIGHTNING_MIN_APART, LIGHTNING_MIN_ELEVATION, lightningAngles } from "./lightningDirections";

for (const seed of ["deck-1", "bridge", "", "a-very-long-map-id-0123456789"]) {
  const dirs = lightningAngles(seed);
  assert.equal(dirs.length, 4);
  // stable per map (the bake cache depends on it)
  assert.deepEqual(dirs, lightningAngles(seed));
  for (const [az, el] of dirs) {
    assert.ok(az >= 0 && az < 360);
    assert.ok(el >= LIGHTNING_MIN_ELEVATION && el <= LIGHTNING_MAX_ELEVATION);
  }
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const d = Math.abs(dirs[i][0] - dirs[j][0]) % 360;
    assert.ok(Math.min(d, 360 - d) >= LIGHTNING_MIN_APART);
  }
}
assert.notDeepEqual(lightningAngles("deck-1"), lightningAngles("deck-2"));
const own: [number, number][] = [[0, 40], [90, 40], [180, 40], [270, 40]];
assert.deepEqual(lightningAngles("deck-1", own), own);
console.log("lightningDirections ok");
