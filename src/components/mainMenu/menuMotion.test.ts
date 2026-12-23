import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MENU_OUT_MS, exitTo } from "./menuMotion";

assert.equal(exitTo(null, "settings"), "left", "the list makes room for a page");
assert.equal(exitTo("settings", null), "right", "and the page goes back where it came from");
// the last item is out by the time the next thing is put there
const css = readFileSync("src/components/mainMenu/mainMenu.css", "utf8");
const [, length, step] = /--menu-out: (\d+)ms; --menu-out-step: (\d+)ms;/.exec(css)!.map(Number);
assert.ok(length + 8 * step <= MENU_OUT_MS, `${length} + 8 * ${step}`);
console.log("menuMotion ok");
