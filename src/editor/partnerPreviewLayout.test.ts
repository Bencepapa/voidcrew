import assert from "node:assert/strict";
import { wallMeetings } from "../render/reliefSeams";
import { partnerPreviewLayout } from "./partnerPreviewLayout";

for (const size of [3, 5] as const) {
  const walls = partnerPreviewLayout(size);
  assert.equal(walls.length, 4 * size);
  assert.equal(new Set(walls.map(({ x, z }) => `${x},${z}`)).size, walls.length);
  const meetings = wallMeetings(walls);
  assert.equal(meetings.length, walls.length);
  const mixed = meetings.filter(({ a, b }) => {
    const roles = new Set([walls[a.panel].role, walls[b.panel].role]);
    return roles.has("edited") && roles.has("partner");
  });
  assert.deepEqual(mixed.map(({ mode }) => mode).sort(), [-1, 0, 1]);
}
