// Run: npx tsx src/game/itemArt.test.ts
// every item must be seen on the floor when dropped
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import builtin from "./builtinImages.json";
import { floorSprite } from "./itemArt";
import { ITEM_TYPES } from "./items";

const built = JSON.stringify(builtin);
const unseen = Object.keys(ITEM_TYPES).filter(id => !existsSync(`public/textures/${floorSprite(id)}/diffuse.png`) && !built.includes(`"${id}":{"type":"item"`));
assert.deepEqual(unseen, []);
console.log("itemArt: ok");
