// Run: npx tsx src/game/fantasyUiPrefs.test.ts
import assert from "node:assert/strict";
import { FANTASY_UI_DEFAULTS, parseFantasyUiPrefs, resolveMobileGui } from "./fantasyUiPrefs";

// defaults: arrows off, panels always open, mobile GUI automatic
assert.deepEqual(parseFantasyUiPrefs(null), FANTASY_UI_DEFAULTS);
assert.equal(FANTASY_UI_DEFAULTS.arrows, false);
assert.equal(FANTASY_UI_DEFAULTS.panels, "full");
assert.equal(FANTASY_UI_DEFAULTS.mobileGui, "auto");

// the valid fields are kept, the rest fall back
assert.deepEqual(parseFantasyUiPrefs('{"v":1,"arrows":true,"panels":"dock","mobileGui":"x","floatArrows":3}'), {
  ...FANTASY_UI_DEFAULTS,
  arrows: true,
  panels: "dock",
});
assert.deepEqual(parseFantasyUiPrefs("not json"), FANTASY_UI_DEFAULTS);

// automatic mobile GUI: on for touch or a small screen
assert.equal(resolveMobileGui("auto", { coarse: true, width: 1920, height: 1080 }), true);
assert.equal(resolveMobileGui("auto", { coarse: false, width: 844, height: 390 }), true);
assert.equal(resolveMobileGui("auto", { coarse: false, width: 1920, height: 1080 }), false);
assert.equal(resolveMobileGui("on", { coarse: false, width: 1920, height: 1080 }), true);
assert.equal(resolveMobileGui("off", { coarse: true, width: 800, height: 400 }), false);

console.log("fantasyUiPrefs: ok");
