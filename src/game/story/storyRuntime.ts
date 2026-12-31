// The running game's single StoryEngine (module state like meta.ts / inventoryStore.ts).
// The game raises events and talks to NPCs here; the engine's Effect[] are applied to the real
// inventory, credits, shop window and log, in order. Saving is postponed while a dialogue, a shop
// or a cutscene is on (canSave below), and flushed when it is over.
// Vite-only (the story files come from import.meta.glob): the pure parts are storyHost / storyEffects /
// storySaveGate, with tests.
import { useSyncExternalStore } from "react";
import { getStorySources, subscribeStorySources } from "../../story/load";
import { crewOf } from "../crew";
import { removeItem } from "../inventory";
import { addToInventory, changeInventory, getInventory } from "../inventoryStore";
import { getMeta, loadStoryState, saveStoryState, setCredits } from "../meta";
import { activeWorld, type WorldId } from "../worlds";
import { scenePortraits } from "./scenePortraits";
import { stageMoves } from "./sceneStage";
import { applyStoryEffects, touchesInventory, type StoryEffectTarget } from "./storyEffects";
import { createStoryHost } from "./storyHost";
import { requestLightningStrike } from "../../render/lightning";
import { createSaveGate, hostCanSave } from "./storySaveGate";
import { StoryEngine, type DialogueView, type Effect } from "./storyEngine";
import type { QuestState, StoryState } from "./state";
import type { BuiltStory } from "./storyBundle";
import { baseNpcType } from "./storySources";
import { getStoryGameBridge } from "./storyGameBridge";
import { getStoryRollVerbose } from "./storySettings";
import { t } from "../../i18n";

export interface StoryUiHandlers {
  /** a story `@shop` (its id, or the NPC's own) - open the shop window */
  openShop?: (shop: string) => void;
  /** a line for the game's log (a story beat, a party remark) */
  log?: (text: string, kind?: "success" | "warn") => void;
  /** Show a story line over a view that has no game log. */
  text?: (text: string) => void;
  /** a story `@map`: take the party there */
  openMap?: (map: string) => void;
}

const LOG_SIZE = 50;

let engine: StoryEngine | null = null;
let engineWorld: WorldId | undefined;
let loaded: BuiltStory | null = null;
let view: DialogueView | null = null;
/** an `[on] @window` dialogue over the game (not an NPC talk) */
let windowView: DialogueView | null = null;
let ownShop: string | undefined;
let pendingShop: string | undefined;
let pendingTravel: string | undefined;
let pendingMapEntry: { world: WorldId; id?: string } | undefined;
// an old dialogue library (not the engine's) is open: saving waits for it too
let externalDialogue = false;
let storyDialogue = false;
let shopOpen = false;
let cutscene = false;
let effects: Effect[] = [];
let revision = 0;
let ui: StoryUiHandlers = {};

const listeners = new Set<() => void>();
let booting = false;
const notify = () => {
  if (booting) return;
  revision++;
  for (const l of listeners) l();
};

export function subscribeStory(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Re-render on any story change (a passage, an effect, a debug edit). */
export const useStoryRevision = (): number => useSyncExternalStore(subscribeStory, () => revision, () => revision);

/** The app's side of the effects (the shop window, the log). Call it from an effect. */
export function configureStoryUi(handlers: StoryUiHandlers) {
  ui = { ...ui, ...handlers };
  // (a @shop in the very first passage came before the popup mounted)
  if (handlers.openShop && pendingShop) {
    const id = pendingShop;
    pendingShop = undefined;
    handlers.openShop(id);
  }
  if (handlers.openMap) gate.request();
}

/** The host's canSave: the engine's own dialogue/shop/cutscene, plus an old dialogue library's window. */
export function canSave(): boolean {
  return !!engine && hostCanSave(engine.canSave(), externalDialogue || storyDialogue);
}

// a `@map` travels at the same calm moment a save is allowed: no dialogue, shop or scene is on
function travel() {
  const map = pendingTravel, open = ui.openMap;
  if (!map || !open) return;
  pendingTravel = undefined;
  // (not inside the story call that asked: arriving raises events of its own)
  setTimeout(() => open(map), 0);
}

const gate = createSaveGate(canSave, () => { if (engine && engineWorld) saveStoryState(engineWorld, engine.snapshot()); travel(); });

/** The name the story gave a character (`@name`). Safe to call while rendering. */
export const storyName = (id: string): string | undefined => engine?.state.names?.[id];

/** The story keeps the interface off the screen between two scenes too (`campaign.felulet_rejtve`). */
export const storyHidesUi = (): boolean => engine?.state.campaign.felulet_rejtve === true;

/** The story asks for the party to be rearranged (`campaign.sorrend_tipp`): the hint is up until `storyOrderHintDone`. */
export const storyOrderHint = (): boolean => engine?.state.campaign.sorrend_tipp === true;
export function storyOrderHintDone() {
  if (!engine?.debugSetVar("campaign", "sorrend_tipp", false)) return;
  gate.request();
  notify();
}

/** The speakers of a story file, to fetch their portraits ahead. */
export const storyPortraits = (file: string) => { const story = engine?.bundle.files[file]; return story ? scenePortraits(story) : []; };

/** The gravedigger has stopped the hole in the crypt (`campaign.kripta_betomve`). */
export const storyCryptMended = (): boolean => engine?.state.campaign.kripta_betomve === true;

let caption: { id: number; text: string } | null = null;
let captionTimer: ReturnType<typeof setTimeout> | undefined;
const showCaption = (text: string) => {
  caption = { id: (caption?.id ?? 0) + 1, text };
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => { caption = null; notify(); }, 3600);
  notify();
};
/** The caption to show over the game view for a few seconds (a party notice). */
export const useStoryCaption = () => useSyncExternalStore(subscribeStory, () => caption, () => caption);

/** the log's line about someone joining or leaving the party (`name`: as it was before it left) */
export function storyNotice(action: "join" | "leave", who: string, name = speakerName(who)) {
  const text = t(action === "join" ? "story.partyJoined" : "story.partyLeft", { name });
  ui.log?.(text, action === "join" ? "success" : "warn");
  showCaption(text);
}

export const speakerName = (id: string) => storyName(id) ?? crewOf(activeWorld()).find((c) => c.id === id)?.name ?? id.toUpperCase();

function effectTarget(): StoryEffectTarget {
  return {
    give: (item, n) => { addToInventory([{ item, count: n }]); },
    take: (item, n) => { changeInventory((inv) => removeItem(inv, item, n).inv); },
    reward: (what, n) => {
      if (what === "credits") setCredits(getMeta().credits + n);
      else console.warn(`[story] @reward ${what} ${n}: only credits are wired`);
    },
    shop: (shop) => {
      const id = shop ?? ownShop;
      if (id) { if (ui.openShop) ui.openShop(id); else pendingShop = id; }
      else console.warn("[story] @shop has no id and the NPC has no shop");
    },
    end: () => { /* the view already carries ended: true; the box shows its close button */ },
    text: (text) => { ui.log?.(text); ui.text?.(text); },
    banter: (speaker, text, reply) => {
      ui.log?.(speaker ? `${speakerName(speaker)}: ${text}` : text);
      if (reply) setTimeout(() => ui.log?.(`${speakerName(reply.speaker)}: ${reply.text}`), reply.delayMs);
    },
    chapterStarted: () => { /* saved after the batch */ },
    chapterEnded: () => { /* saved after the batch */ },
    storyEnded: () => { /* saved after the batch */ },
    chapterBlocked: () => { /* saved after the batch */ },
    questChanged: () => { /* saved after the batch */ },
    emit: () => { /* the engine queued it itself; nothing for the game to do */ },
    glass: (action, cell, side) => getStoryGameBridge()?.glass(action, cell, side),
    lightning: () => requestLightningStrike(),
    map: (map) => { pendingTravel = map; },
    sun: (amount, ms) => stageMoves([{ k: "sun", amount, ms }], performance.now()),
    stat: (who, stat, delta, durationMs) => {
      getStoryGameBridge()?.changeStat(who, stat, delta, durationMs);
    },
    partyJoin: (who, quiet) => {
      if (getStoryGameBridge()?.join(who)) { if (!quiet) storyNotice("join", who); }
      else console.warn(`[story] @party join ${who}: no free slot or unknown crew id`);
    },
    partyLeave: (who, quiet) => {
      const name = speakerName(who);
      if (getStoryGameBridge()?.leave(who)) { if (!quiet) storyNotice("leave", who, name); }
      else console.warn(`[story] @party leave ${who}: not in the party or the last member`);
    },
    roll: (_who, stat, roll, _modifier, target, success) => {
      const result = success ? t("story.rollSuccess") : t("story.rollFailure");
      ui.log?.(getStoryRollVerbose() ? t("story.rollCheck", { stat, roll, target, result }) : result);
    },
    window: (file, passage, text, choices, ended, scene) => {
      windowView = { npc: "", file, passage, text, choices, ended, ...(scene && { scene }) };
      view = windowView;
      storyDialogue = true;
    },
    error: (e) => {
      const line = `[story] ${e.file ?? "?"}${e.passage ? `/${e.passage}` : ""}: ${e.message}`;
      if (e.severity === "error") console.error(line); else console.warn(line);
    },
  };
}

function apply(next: Effect[]) {
  effects = [...effects, ...next].slice(-LOG_SIZE);
  if (!engine) return;
  applyStoryEffects(next, effectTarget());
  // (the inventory just changed: a quest's readiness follows it)
  if (touchesInventory(next)) {
    const more = engine.refreshQuests();
    if (more.length) { apply(more); return; }
  }
  gate.request();
  notify();
}

function ensure(): StoryEngine | null {
  const world = activeWorld();
  const next = getStorySources(world).built;
  if (engineWorld === world && loaded === next) return engine;
  // Finish the current interaction with its original bundle before swapping engines.
  if (externalDialogue || shopOpen || cutscene || (engine && !canSave())) return engine;
  gate.flush();
  const saved = engine && engineWorld === world ? engine.snapshot() : loadStoryState(world);
  engineWorld = world;
  loaded = next;
  engine = null;
  view = null;
  if (!loaded) return null;
  for (const problem of loaded.problems) {
    const where = problem.passage ? `${problem.file}/${problem.passage}` : problem.file;
    const line = `[story] ${where}: ${problem.message}`;
    if (problem.severity === "error") console.error(line);
    else console.warn(line);
  }
  const activeIds = () => {
    const b = getStoryGameBridge();
    return b ? b.crew().map((c) => c.id) : crewOf(world).map((c) => c.id);
  };
  const host = createStoryHost({
    inventory: getInventory,
    party: activeIds,
    stat: (who, stat) => getStoryGameBridge()?.stat(who, stat),
    allCrew: () => crewOf(world).map((c) => c.id),
  });
  engine = new StoryEngine(loaded.bundle, host);
  booting = true;
  try {
    if (saved) {
      engine.load(saved);
      apply([...engine.beginCampaignIfNeeded(), ...engine.refreshQuests()]);
    } else apply(engine.startCampaign());
    if (pendingMapEntry?.world === world) {
      const { id } = pendingMapEntry;
      pendingMapEntry = undefined;
      if (!engine.state.ended || !engine.bundle.campaign) apply(engine.dispatch("map_entered", id));
    }
  } finally {
    booting = false;
  }
  return engine;
}

subscribeStorySources(() => {
  if (engineWorld !== undefined) ensure();
  notify();
});

/** The story from the base as it is now (a new game's: from the beginning). Only while nothing of it is on screen. */
export function restartStory() {
  engine = null;
  loaded = null;
  view = windowView = null;
  ownShop = pendingShop = pendingTravel = pendingMapEntry = undefined;
  externalDialogue = storyDialogue = shopOpen = cutscene = false;
  effects = [];
  ensure();
  notify();
}

/** Save now if it is allowed, else wait for the dialogue / shop / cutscene to end. */
export function storySave() {
  if (ensure()) gate.request();
}

// ---- what the game calls ----

export const storyEnabled = (): boolean => ensure() !== null;

/**
 * The NPC id the story knows: the actor type (`ActorSpec.actor`), or the type without its trailing
 * variant number (smith1 -> smith) when only that one has an entry.
 */
export function storyNpcId(actorType: string): string {
  const e = ensure();
  if (!e) return actorType;
  if (e.resolveEntry(actorType)) return actorType;
  const stripped = baseNpcType(actorType);
  return stripped !== actorType && e.resolveEntry(stripped) ? stripped : actorType;
}

/** Whether the story has an entry for this NPC right now (its entry resolution). */
export function storyHandles(actorType: string): boolean {
  const e = ensure();
  return !!e && !!e.resolveEntry(storyNpcId(actorType));
}

/** Start the story's talk with an NPC (its own shop id opens a parameter-less @shop). null: no entry, use the old path. */
export function storyTalk(actorType: string, shop?: string): DialogueView | null {
  const e = ensure();
  if (!e || !e.resolveEntry(storyNpcId(actorType))) return null;
  ownShop = shop;
  pendingShop = undefined;
  windowView = null;
  const r = e.talk(storyNpcId(actorType));
  storyDialogue = !!r.view;
  view = r.view;
  apply(r.effects);
  return view;
}

export function storyChoose(index: number): DialogueView | null {
  const e = ensure();
  if (!e) return null;
  const r = e.choose(index);
  if (windowView) windowView = r.view ?? windowView;
  if (r.view) view = r.view;
  apply(r.effects);
  return view;
}

/** The dialogue or event window closed (Esc, walk away, Close): the engine settles what waited for it. */
export function storyEndDialogue() {
  const e = ensure();
  if (!e) return;
  storyDialogue = false;
  view = null;
  windowView = null;
  ownShop = undefined;
  pendingShop = undefined;
  apply(e.endDialogue());
  ensure();
}

export const storyCurrentView = (): DialogueView | null => view;

/** The `[on] @window` dialogue on screen, if it is one (not an NPC talk). */
export const storyCurrentWindow = (): DialogueView | null => windowView;

/** An old (non-story) dialogue library's window opened or closed. */
export function storySetDialogue(on: boolean) {
  externalDialogue = on;
  engine?.setExternal(on);
  if (!on) { gate.flush(); if (engineWorld !== undefined) ensure(); resumeWindows(); }
}

export function storySetShopOpen(on: boolean) {
  shopOpen = on;
  engine?.setShopOpen(on);
  if (!on) { gate.flush(); if (engineWorld !== undefined) ensure(); resumeWindows(); }
}

export function storySetCutscene(on: boolean) {
  cutscene = on;
  engine?.setCutscene(on);
  if (!on) { gate.flush(); if (engineWorld !== undefined) ensure(); resumeWindows(); }
}

/** Combat/aim started or ended: an `@window` handler waits for a calm moment. */
export function storySetCombat(on: boolean) {
  engine?.setCombat(on);
  if (!on) resumeWindows();
}

/** A window that waited for the calm moment may open now. */
function resumeWindows() {
  if (!engine) return;
  const more = engine.resume();
  if (more.length) apply(more);
}

/** A game event (`enemy_dead tyrant`, `item_picked lana_ring`, `level_exit deck1`, `map_entered deck1`). */
export function storyEvent(event: string, arg?: string) {
  const e = ensure();
  if (!e) {
    // The map can arrive before IndexedDB or the world’s shared story listing.
    if (event === "map_entered") pendingMapEntry = { world: activeWorld(), id: arg };
    return;
  }
  if (e.state.ended && e.bundle.campaign) return;
  apply(e.dispatch(event, arg));
}

/**
 * The inventory lost something the story did not take itself (an item dropped on the ground): a quest whose
 * `readyWhen` counted it is no longer ready. No event is raised (it is not a pick-up).
 */
export function storyInventoryChanged() {
  const e = ensure();
  if (!e || (e.state.ended && e.bundle.campaign)) return;
  const changed = e.refreshQuests();
  if (changed.length) apply(changed);
}

// the journal's quests: every quest the story has started (not the expired ones), with its title and goal
export interface QuestLine { id: string; title: string; goal: string; state: QuestState }
export function storyQuestLog(): QuestLine[] {
  const e = ensure();
  if (!e) return [];
  const states = e.snapshot().quests;
  return Object.values(e.bundle.files).flatMap((f) => f.quests)
    .filter((q) => states[q.id] && states[q.id] !== "expired")
    .map((q) => ({ id: q.id, title: q.title, goal: q.goal, state: states[q.id] as QuestState }));
}

// ---- the debug panel ----

export interface StoryDebug {
  status: ReturnType<StoryEngine["status"]>;
  state: StoryState;
  chapters: string[];
  quests: string[];
  log: readonly Effect[];
  canSave: boolean;
}

export function storyDebug(): StoryDebug | null {
  const e = ensure();
  if (!e) return null;
  const files = Object.values(e.bundle.files);
  return {
    status: e.status(),
    state: e.snapshot(),
    chapters: e.bundle.order.filter((id) => e.bundle.files[id].kind === "chapter"),
    quests: files.flatMap((f) => f.quests.map((q) => q.id)),
    log: effects,
    canSave: canSave(),
  };
}

export function storyDebugSetVar(scope: string, name: string, value: number | string | boolean): boolean {
  const e = ensure();
  if (!e) return false;
  const ok = e.debugSetVar(scope, name, value);
  if (ok) gate.request();
  notify();
  return ok;
}

export function storyDebugSetQuest(id: string, state: QuestState): boolean {
  const e = ensure();
  if (!e) return false;
  const ok = e.debugSetQuest(id, state);
  if (ok) gate.request();
  notify();
  return ok;
}

/** "Reset save": the meta is fresh again, so the story starts over too. */
export function storyReset() {
  const e = ensure();
  if (!e) return;
  effects = [];
  pendingTravel = undefined;
  view = null;
  windowView = null;
  apply(e.startCampaign());
}

export function storyJumpToChapter(chapter: string) {
  const e = ensure();
  if (e) apply(e.jumpToChapter(chapter));
}
