import { enterChapter, type StoryState } from "./state";
import { StoryEngine, type StepResult } from "./storyEngine";
import type { StoryBundle } from "./storyParse";
import { withStoryDefaults } from "./storyStateDefaults";

export function previewInitialState(bundle: StoryBundle, file: string): StoryState {
  const state = withStoryDefaults(bundle);
  const campaign = bundle.campaign && bundle.files[bundle.campaign];
  const chapter = bundle.files[file]?.kind === "chapter" ? file : campaign ? campaign.start : undefined;
  const definition = chapter && bundle.files[chapter];
  return definition && definition.kind === "chapter" ? enterChapter(state, definition.id, definition.vars) : state;
}

export function createStoryPreview(bundle: StoryBundle, state: StoryState, inventoryText: string, partyText: string) {
  const words = (value: string) => value.split(/[\s,]+/).filter(Boolean);
  const inventory = new Map<string, number>();
  const party = new Set(words(partyText));
  for (const token of words(inventoryText)) {
    const [item, count = "1"] = token.split("=");
    const n = Number(count);
    if (item && Number.isSafeInteger(n) && n > 0) inventory.set(item, (inventory.get(item) ?? 0) + n);
  }
  const engine = new StoryEngine(bundle, { has: item => inventory.get(item) ?? 0, party: id => party.has(id) }, state);
  function apply(result: StepResult): StepResult {
    let changed = false;
    for (const effect of result.effects) {
      if (effect.kind !== "give" && effect.kind !== "take") continue;
      changed = true;
      const count = (inventory.get(effect.item) ?? 0) + (effect.kind === "give" ? effect.n : -effect.n);
      if (count > 0) inventory.set(effect.item, count);
      else inventory.delete(effect.item);
    }
    return changed ? { ...result, effects: [...result.effects, ...engine.refreshQuests()] } : result;
  }
  return {
    engine,
    start: (file: string, passage: string) => apply(engine.testPassage(file, passage)),
    choose: (index: number) => apply(engine.choose(index)),
  };
}

