// Run: npx tsx src/game/story/storyCommands.test.ts
// @stat, @party, @roll, stat() and the @window event window: parse, checker and engine behaviour.
import assert from "node:assert/strict";
import { checkSources } from "./storyCheck";
import { StoryEngine, type Effect, type StoryHost } from "./storyEngine";
import { buildBundle } from "./storyParse";
import { applyStatDelta } from "./storyCrew";
import { createStoryPreview, previewInitialState } from "./storyPreview";

const kinds = (fx: Effect[]) => fx.map((f) => f.kind);

function host(over: Partial<StoryHost> = {}): StoryHost {
  return {
    has: () => 0,
    party: (id) => id === "aldra",
    stat: (who, name) => (who === "aldra" ? (name === "HP" ? 20 : 10) : undefined),
    activeCrew: () => ["aldra"],
    allCrew: () => ["aldra", "borin", "merlen", "elara"],
    ...over,
  };
}

const base = (body: string) => `:: FileData
@kind chapter
${body}`;
const BUNDLE = [
  { id: "campaign", twee: `:: FileData
@kind campaign
@start ch
:: R [chapter]
@chapter ch
@next end
` },
  { id: "ch", twee: base(`:: Start
@end
`) },
];

// ---- @stat: active/all expand, the duration is play minutes, a bad stat is an effect
{
  const { bundle } = buildBundle([BUNDLE[0], { id: "ch", twee: base(`
:: S
@stat active HP +5
@stat all EN -3 2m
@stat aldra MANA +1
@stat aldra WIS +1
@end
`) }]);
  const e = new StoryEngine(bundle, host());
  e.startCampaign();
  const fx = e.testPassage("ch", "S").effects;
  const stats = fx.filter((f) => f.kind === "stat");
  assert.deepEqual(stats, [
    { kind: "stat", who: "aldra", stat: "HP", delta: 5 },
    { kind: "stat", who: "aldra", stat: "EN", delta: -3, durationMs: 120000 },
    { kind: "stat", who: "borin", stat: "EN", delta: -3, durationMs: 120000 },
    { kind: "stat", who: "merlen", stat: "EN", delta: -3, durationMs: 120000 },
    { kind: "stat", who: "elara", stat: "EN", delta: -3, durationMs: 120000 },
    { kind: "stat", who: "aldra", stat: "EN", delta: 1 },
  ]);
  assert.ok(fx.some((f) => f.kind === "error" && /Unknown stat "WIS"/.test(f.message)));
}

// ---- @party: join and leave effects, the last member can't leave
{
  const { bundle } = buildBundle([BUNDLE[0], { id: "ch", twee: base(`
:: P1
@party join borin
@end
:: P2
@party leave aldra
@end
:: P3
@party leave borin
@end
`) }]);
  const e = new StoryEngine(bundle, host());
  e.startCampaign();
  assert.deepEqual(kinds(e.testPassage("ch", "P1").effects), ["partyJoin", "end"]);
  assert.ok(e.testPassage("ch", "P2").effects.some((f) => f.kind === "error" && /must not be empty/.test(f.message)));
  const many = new StoryEngine(bundle, host({ activeCrew: () => ["aldra", "borin"], party: (id) => id === "aldra" || id === "borin" }));
  many.startCampaign();
  assert.deepEqual(kinds(many.testPassage("ch", "P3").effects), ["partyLeave", "end"]);
}

// ---- @roll: d20 + floor(stat/5), branch to the success passage
{
  const { bundle } = buildBundle([BUNDLE[0], { id: "ch", twee: base(`
:: Check
@roll aldra HP 10 -> Good | Bad
:: Good
Good end.
@end
:: Bad
Bad end.
@end
`) }]);
  const e = new StoryEngine(bundle, host(), undefined, { rng: () => 0.7 });
  e.startCampaign();
  const r = e.testPassage("ch", "Check");
  const roll = r.effects.find((f) => f.kind === "roll");
  assert.deepEqual(roll, { kind: "roll", who: "aldra", stat: "HP", roll: 15, modifier: 4, target: 10, success: true });
  assert.equal(r.view?.passage, "Good");
  const forced = new StoryEngine(bundle, host(), undefined, { rollOverride: "fail" });
  forced.startCampaign();
  assert.equal(forced.testPassage("ch", "Check").view?.passage, "Bad");
}

// ---- stat() in a condition reads the host
{
  const { bundle } = buildBundle([BUNDLE[0], { id: "ch", twee: base(`
:: Q
@if stat(aldra, HP) >= 15
High
@endif
@end
`) }]);
  const e = new StoryEngine(bundle, host());
  e.startCampaign();
  assert.equal(e.testPassage("ch", "Q").view?.text, "High");
}

// ---- checker: unknown stats, crew and broken @roll targets
{
  const broken = `:: FileData
@kind global
:: Bad
@stat mira HP +5
@party join mira
@roll aldra AGI 10 -> One | Two
@roll aldra HP 10 -> Missing | Two
@if stat(aldra, WIS) > 1
@end
`;
  const problems = checkSources([{ id: "bad", twee: broken }], { crew: ["aldra"] }).problems;
  const errors = problems.filter((p) => p.severity === "error").map((p) => p.message);
  assert.ok(errors.some((m) => /Unknown crew member "mira" in @stat/.test(m)));
  assert.ok(errors.some((m) => /Unknown crew member "mira" in @party join/.test(m)));
  assert.ok(errors.some((m) => /Unknown stat "AGI"/.test(m)));
  assert.ok(errors.some((m) => /@roll success.*"Missing"|Broken @roll success/.test(m)));
  assert.ok(errors.some((m) => /Unknown stat "WIS"/.test(m)));
}

// ---- @window: an [on] window opens over the game, waits for combat, then branches
{
  const { bundle } = buildBundle([BUNDLE[0], { id: "ch", twee: base(`
:: Boom [on]
@on boom
@window
Boom text.
[[Continue->After]]
:: After
After text.
@end
`) }]);
  const e = new StoryEngine(bundle, host());
  e.startCampaign();
  e.setCombat(true);
  assert.deepEqual(e.dispatch("boom"), []); // queued
  assert.equal(e.canSave(), true);
  e.setCombat(false);
  const fx = e.resume();
  const win = fx.find((f) => f.kind === "window");
  assert.ok(win && win.kind === "window");
  assert.equal(win.text, "Boom text.");
  assert.deepEqual(win.choices.map((c) => c.label), ["Continue"]);
  assert.equal(e.canSave(), false);
  const r = e.choose(0);
  assert.equal(r.view?.text, "After text.");
  assert.equal(r.view?.ended, true);
  e.endDialogue();
  assert.equal(e.canSave(), true);
}

// ---- the preview: editable stats, forced rolls and a fired event window
{
  const { bundle } = buildBundle([BUNDLE[0], { id: "ch", twee: base(`
:: Check
@roll aldra HP 100 -> Good | Bad
:: Good
Good preview.
@end
:: Bad
Bad preview.
@end
:: Boom [on]
@on boom
@window
Boom preview.
[[Next->After]]
:: After
After preview.
@end
`) }]);
  const preview = createStoryPreview(bundle, previewInitialState(bundle, "ch"), "", "aldra", { stats: { "aldra.HP": 20 }, roll: "success" });
  assert.equal(preview.start("ch", "Check").view?.passage, "Good");
  const win = preview.fire("boom");
  assert.equal(win.view?.text, "Boom preview.");
  assert.equal(preview.fire("nothing").view?.text, "Boom preview."); // the window stays
}

// helper purity: the stat delta clamps
{
  const c = { id: "x", name: "X", role: "R", hp: 5, maxHp: 10, en: 2, maxEn: 4 };
  assert.deepEqual(applyStatDelta(c, "HP", -20), { ...c, hp: 0 });
  assert.deepEqual(applyStatDelta(c, "EN", 20), { ...c, en: 4 });
}

console.log("story commands ok");
