import assert from "node:assert/strict";
import { createRoomCaptureSchedule } from "./roomCaptureSchedule";

const edit = createRoomCaptureSchedule();
edit.invalidate(0, true, true);
edit.invalidate(250, true, true);
assert.equal(edit.canCapture(749, false, true, false), false);
edit.invalidate(800, false, true);
assert.equal(edit.canCapture(1100, false, true, true), false, "queued or active bake");
edit.invalidate(1200, false, true);
assert.equal(edit.canCapture(1249, false, true, false), false, "light grid upload gap");
assert.equal(edit.canCapture(1250, true, true, false), false, "flat structure preview");
assert.equal(edit.canCapture(1250, false, true, false), true);
edit.started(1250);
assert.equal(edit.canCapture(1499, false, true, false), false);
assert.equal(edit.canCapture(1500, false, true, false), true);

const play = createRoomCaptureSchedule();
play.invalidate(100, false, false);
assert.equal(play.canCapture(599, false, false, true), false);
assert.equal(play.canCapture(600, false, false, true), true, "gameplay can use its initial quick bake");
