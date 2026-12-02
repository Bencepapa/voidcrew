import { enterChapter, type StoryState } from "./state";
import { StoryEngine, type StepResult } from "./storyEngine";
import type { StoryBundle } from "./storyParse";
import { withStoryDefaults } from "./storyStateDefaults";
import { normalizeStat, type StoryStat } from "./storyCrew";
import { allKnownCrew, joinPartyFor, leavePartyOf } from "../party";

export function previewInitialState(bundle: StoryBundle, file: string): StoryState {
  const state = withStoryDefaults(bundle);
  const campaign = bundle.campaign && bundle.files[bundle.campaign];
  const chapter = bundle.files[file]?.kind === "chapter" ? file : campaign ? campaign.start : undefined;
  const definition = chapter && bundle.files[chapter];
  return definition && definition.kind === "chapter" ? enterChapter(state, definition.id, definition.vars) : state;
}

export type RollMode = "random" | "success" | "fail";

export interface StoryPreviewOptions {
  /** starting stats, keyed "who.HP" / "who.EN" */
  stats?: Readonly<Record<string, number>>;
  /** force every @roll's outcome (the UI's switch); random uses the dice */
  roll?: RollMode;
  /** injectable dice for tests */
  rng?: () => number;
  /** the roster @party join may draw from (defaults to both worlds' crew) */
  crew?: readonly string[];
}

export const previewStatKey = (who: string, stat: StoryStat): string => `${who}.${stat}`;

export function createStoryPreview(bundle: StoryBundle, state: StoryState, inventoryText: string, partyText: string, options: StoryPreviewOptions = {}) {
  const words = (value: string) => value.split(/[\s,]+/).filter(Boolean);
  const inventory = new Map<string, number>();
  const party = new Set(words(partyText));
  const roster = [...(options.crew ?? allKnownCrew())];
  const stats = new Map<string, number>();
  for (const [key, value] of Object.entries(options.stats ?? {})) {
    const dot = key.lastIndexOf(".");
    const stat = normalizeStat(key.slice(dot + 1));
    if (dot > 0 && stat && Number.isFinite(value)) stats.set(previewStatKey(key.slice(0, dot), stat), value);
  }
  for (const token of words(inventoryText)) {
    const [item, count = "1"] = token.split("=");
    const n = Number(count);
    if (item && Number.isSafeInteger(n) && n > 0) inventory.set(item, (inventory.get(item) ?? 0) + n);
  }
  const engine = new StoryEngine(bundle, {
    has: item => inventory.get(item) ?? 0,
    party: id => party.has(id),
    stat: (who, name) => {
      const stat = normalizeStat(name);
      return stat ? stats.get(previewStatKey(who, stat)) : undefined;
    },
    activeCrew: () => [...party],
    allCrew: () => roster,
  }, state, { rng: options.rng, rollOverride: options.roll ?? "random" });

  function apply(result: StepResult): StepResult {
    let changed = false;
    for (const effect of result.effects) {
      if (effect.kind === "give" || effect.kind === "take") {
        changed = true;
        const count = (inventory.get(effect.item) ?? 0) + (effect.kind === "give" ? effect.n : -effect.n);
        if (count > 0) inventory.set(effect.item, count);
        else inventory.delete(effect.item);
      } else if (effect.kind === "stat") {
        changed = true;
        const key = previewStatKey(effect.who, effect.stat);
        stats.set(key, Math.max(0, (stats.get(key) ?? 0) + effect.delta));
      } else if (effect.kind === "partyJoin") {
        const next = joinPartyFor(roster, [...party], effect.who);
        if (next) { party.clear(); for (const id of next) party.add(id); changed = true; }
      } else if (effect.kind === "partyLeave") {
        const next = leavePartyOf([...party], effect.who);
        if (next) { party.clear(); for (const id of next) party.add(id); changed = true; }
      }
    }
    const view = engine.currentView() ?? result.view;
    return changed ? { view, effects: [...result.effects, ...engine.refreshQuests()] } : { ...result, view };
  }
  return {
    engine,
    stats,
    party,
    start: (file: string, passage: string) => apply(engine.testPassage(file, passage)),
    choose: (index: number) => apply(engine.choose(index)),
    fire: (event: string, arg?: string) => apply({ view: engine.currentView(), effects: engine.dispatch(event, arg) }),
    setStat: (who: string, stat: StoryStat, value: number) => {
      stats.set(previewStatKey(who, stat), Math.max(0, Math.round(value)));
    },
  };
}
