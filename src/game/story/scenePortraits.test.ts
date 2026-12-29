// Run: npx tsx src/game/story/scenePortraits.test.ts
import assert from "node:assert/strict";
import { saidBy, scenePortraits } from "./scenePortraits";
import { parseStoryFile } from "./storyParse";

assert.deepEqual(saidBy("BALZAALI (dühös): Nem!"), { speaker: "balzaali", mood: "duhos", text: "Nem!" });
assert.deepEqual(saidBy("HANG: Ki jár ott?"), { speaker: "hang", text: "Ki jár ott?" });
assert.equal(saidBy("Csend van: senki se szól."), undefined);

const file = parseStoryFile([
  ":: FileData", "@kind global", "",
  ":: Egy [on]", "@on map_entered x", "@scene", "(after: 1s)[ANNA (dühös): Hé!]", "ANNA (dühös): Hé, te!", "[[Tovább->Ketto]]", "",
  ":: Ketto", "@scene", "BELA: Igen?",
].join("\n"), "t");
assert.deepEqual(scenePortraits(file), [{ speaker: "anna", mood: "duhos" }, { speaker: "bela" }], "once each, the next passages' too");
console.log("scenePortraits ok");
