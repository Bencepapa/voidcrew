import assert from "node:assert/strict";
import { tweeChange, tweeCompletion } from "./tweeAuthoring";

assert.deepEqual(tweeCompletion("(after: 1s)[@image pi"), { kind: "image", length: 2 });
assert.deepEqual(tweeCompletion('($ambient: "sh'), { kind: "sound", length: 2 });
assert.deepEqual(tweeCompletion("[[Continue->Next pa"), { kind: "passage", length: 7 });
assert.deepEqual(tweeCompletion("@ca"), { kind: "command", length: 3 });
assert.equal(tweeCompletion("email@example"), undefined);
assert.deepEqual(tweeChange("one\n@wait 1\nend", "one\n@wait 25\nend"), { from: 10, to: 11, insert: "25" });
