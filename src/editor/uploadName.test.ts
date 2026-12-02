import assert from "node:assert/strict";
import { nameFromUpload } from "./uploadName";

assert.equal(nameFromUpload("", "stone.wall.png", 60), "stone.wall");
assert.equal(nameFromUpload("   ", "bell.OGG", 100), "bell");
assert.equal(nameFromUpload("Új hang", "bell.wav", 100, ["New sound", "Új hang"]), "bell");
assert.equal(nameFromUpload("My sound", "bell.wav", 100), "My sound");
assert.equal(nameFromUpload("", "abcdefgh.png", 5), "abcde");
