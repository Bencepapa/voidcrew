// Run: npx tsx src/game/story/storyMapCommand.test.ts
import assert from "node:assert/strict";
import { checkSources } from "./storyCheck";
import { StoryEngine } from "./storyEngine";

const campaign = ":: FileData\n@kind campaign\n@start a\n:: A [chapter]\n@chapter a\n@next end\n";
const chapter = (body: string) => ":: FileData\n@kind chapter\n:: Go [on]\n@on chapter_start\n" + body + "\n";
const build = (body: string) => checkSources([{ id: "campaign", twee: campaign }, { id: "a", twee: chapter(body) }]);

const good = build("@map kripta-1");
assert.deepEqual(good.problems.filter(p => p.severity === "error"), []);
const engine = new StoryEngine(good.bundle, { has: () => 0, party: () => false });
assert.deepEqual(engine.startCampaign().filter(e => e.kind === "map"), [{ kind: "map", map: "kripta-1" }]);

for (const bad of ["@map", "@map two words"])
  assert.ok(build(bad).problems.some(p => p.severity === "error" && /@map/.test(p.message)), bad);

console.log("storyMapCommand: ok");
