import assert from "node:assert/strict";
import { test } from "node:test";
import { keepPrograms } from "./keepPrograms";

test("each compiled shader is held once, and none any more when there are too many", () => {
  const programs = [{ usedTimes: 1 }, { usedTimes: 3 }], renderer = { info: { programs } } as never;
  keepPrograms(renderer);
  keepPrograms(renderer);
  assert.deepEqual(programs.map((p) => p.usedTimes), [2, 4]);
  const many = Array.from({ length: 601 }, () => ({ usedTimes: 1 }));
  keepPrograms({ info: { programs: many } } as never);
  assert.ok(many.every((p) => p.usedTimes === 1));
});
