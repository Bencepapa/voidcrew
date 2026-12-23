// The story runtime (no DOM, no storage): campaign start, passages, NPC entry resolution, events, chapters, quests.
// The host passes queries (inventory, party) and applies the returned effects; the engine never touches the game itself.
import { evalBool, evalExpr, type ExprContext, type Value } from "./expr";
import {
  closeChapter, canSave, enterChapter, markOnce, markVisited, newState, passageKey, questState, readVar, setVar, setVarDebug, transitionQuest,
  type QuestAction, type QuestState, type StoryState, type VarOwner,
} from "./state";
import { allNodes, resolveTarget, type ExprRef, type QuestDef, type StoryBundle, type StoryCommand, type StoryFile, type StoryNode } from "./storyParse";
import { withStoryDefaults } from "./storyStateDefaults";
import { diagnostic, type StoryDiagnostic } from "./storyDiagnostics";
import { normalizeStat, resolveCheck, rollD20, statModifier, type StoryStat } from "./storyCrew";
import { boundItem } from "./storyBindings";
import { MAX_PARTY } from "../party";
import type { SceneBeat } from "./storyScene";

/** What the story needs to ask the game. */
export interface StoryHost {
  has(item: string): number;
  party(id: string): boolean;
  /** a crew member's stat (HP, EN); undefined when the id or stat is unknown */
  stat?(who: string, name: string): number | undefined;
  /** the party's crew ids, in slots (for @stat active and the party rules) */
  activeCrew?(): readonly string[];
  /** every known crew id of the world (for @stat all) */
  allCrew?(): readonly string[];
}

export type RollOverride = "success" | "fail" | "random";
export interface EngineOptions {
  rng?: () => number;
  /** the preview's override: force the outcome, or "random" to use the dice */
  rollOverride?: RollOverride;
}

export type Effect =
  | Extract<StoryCommand, { kind: "glass" }>
  | { kind: "sun"; amount: number; ms: number }
  | { kind: "give" | "take"; item: string; n: number }
  | { kind: "reward"; what: string; n: number }
  | { kind: "emit"; event: string; arg?: string }
  | { kind: "shop"; shop?: string }
  /** `@lightning`: one strike on the map */
  | { kind: "lightning" }
  /** the running dialogue was ended by `@end` */
  | { kind: "end" }
  /** text of an `[on]` handler (a chapter intro, a story beat) */
  | { kind: "text"; file: string; passage: string; text: string }
  /** a party remark; `reply` is a second voice that answers after `delayMs` (already guard-checked) */
  | { kind: "banter"; file: string; passage: string; speaker?: string; text: string; reply?: { speaker: string; delayMs: number; text: string } }
  | { kind: "questChanged"; id: string; state: QuestState }
  | { kind: "chapterStarted"; chapter: string }
  /** `next` is the next chapter's id, or "end" when the story ends */
  | { kind: "chapterEnded"; chapter: string; next: string }
  /** a chapter was asked to end but no `@next` rule is true (or the target is unknown): it stays open */
  | { kind: "chapterBlocked"; chapter: string }
  | { kind: "storyEnded" }
  /** a crewmate's stat change; `durationMs` (play time) makes it temporary */
  | { kind: "stat"; who: string; stat: StoryStat; delta: number; durationMs?: number }
  /** `quiet`: no message in the log */
  | { kind: "partyJoin" | "partyLeave"; who: string; quiet?: true }
  /** a stat check: the host logs the short line (or just success/fail, see storySettings.ts) */
  | { kind: "roll"; who: string; stat: StoryStat; roll: number; modifier: number; target: number; success: boolean }
  /** `@map`: the host travels when nothing is open any more */
  | { kind: "map"; map: string }
  /** an `[on]` passage with `@window`: open a dialogue window with its text and choices */
  | { kind: "window"; file: string; passage: string; text: string; choices: { label: string }[]; ended: boolean; scene?: SceneBeat[] }
  | ({ kind: "error"; severity: "error" | "warning"; file?: string; passage?: string } & StoryDiagnostic);

export interface DialogueView {
  npc: string;
  file: string;
  passage: string;
  text: string;
  choices: { label: string }[];
  /** no more choices to make (the host closes the dialogue box; a shop effect may still be open) */
  ended: boolean;
  /** a scene's beats, in order; the choices follow them */
  scene?: SceneBeat[];
}

export interface StepResult { view: DialogueView | null; effects: Effect[] }

interface Choice { label: string; file: string; passage: string }
interface Dialogue { npc: string; choices: Choice[]; view: DialogueView }
interface Run { effects: Effect[]; text: string[]; choices: Choice[]; ended: boolean; cur: { file: string; passage: string }; depth: number; scene?: SceneRun }
/** `taken`: how many entries of the run's text are already beats */
interface SceneRun { beats: SceneBeat[]; taken: number; speaker?: string; timed?: boolean; timers?: Timer[] }
interface Timer { at: number; nodes: StoryNode[] }

const MAX_GOTO_DEPTH = 20;
const MAX_SETTLE_STEPS = 200;

const SAFE_DEFAULT: StoryState = newState();

export class StoryEngine {
  state: StoryState = SAFE_DEFAULT;
  private dlg: Dialogue | null = null;
  private pending: { target?: string } | null = null;
  private queue: { event: string; arg?: string }[] = [];
  private deferred: { file: string; passage: string }[] = [];
  private windowView: DialogueView | null = null;
  private inWindow = false;
  private windowOpen = false;
  private shopOpen = false;
  private cutsceneOn = false;
  private combatOn = false;
  private externalOn = false;

  constructor(readonly bundle: StoryBundle, readonly host: StoryHost, state?: StoryState, readonly options: EngineOptions = {}) {
    if (state) this.state = state;
  }

  // ---- lifecycle ----

  /** A new game: campaign and global variables at their defaults, the campaign's `@start` chapter begun. */
  startCampaign(): Effect[] {
    this.load(newState());
    return this.beginCampaignIfNeeded();
  }

  /** Start a campaign added to a save that previously had only global stories. */
  beginCampaignIfNeeded(): Effect[] {
    const effects: Effect[] = [];
    if (!this.bundle.campaign || this.state.chapter || this.state.ended) return effects;
    const first = this.bundle.files[this.bundle.campaign].start;
    if (!first) effects.push(this.err(diagnostic("missingStartChapter")`The campaign has no @start chapter`));
    else if (this.bundle.files[first]?.kind !== "chapter") effects.push(this.err(diagnostic("unknownStartChapter")`@start "${first}" is not a chapter file`));
    else {
      this.startChapter(first, effects);
      this.settle(effects);
    }
    return effects;
  }

  /** Continue from a saved state (a running dialogue or pending close is not part of a save). */
  load(state: StoryState) {
    this.state = withStoryDefaults(this.bundle, state);
    this.dlg = null;
    this.pending = null;
    this.queue = [];
    this.deferred = [];
    this.windowView = null;
    this.inWindow = false;
    this.windowOpen = false;
  }

  snapshot(): StoryState { return JSON.parse(JSON.stringify(this.state)) as StoryState; }

  status() {
    return { chapter: this.state.chapter, ended: this.state.ended, dialogue: this.dlg ? { npc: this.dlg.npc, file: this.dlg.view.file, passage: this.dlg.view.passage } : null, closePending: this.pending !== null };
  }

  // ---- saving ----

  setShopOpen(on: boolean) { this.shopOpen = on; }
  setCutscene(on: boolean) { this.cutsceneOn = on; }
  /** combat/aim on: an `@window` handler waits for it to end */
  setCombat(on: boolean) { this.combatOn = on; }
  /** an old (non-story) dialogue window is open: an `@window` handler waits for it too */
  setExternal(on: boolean) { this.externalOn = on; }
  canSave(): boolean { return canSave({ dialogue: this.dlg !== null || this.windowOpen, shop: this.shopOpen, cutscene: this.cutsceneOn }); }

  /** A window that waited for a calm moment may open now; the effects are the host's to apply. */
  resume(): Effect[] { const effects: Effect[] = []; this.settle(effects); return effects; }

  private calm(): boolean { return !this.dlg && !this.windowOpen && !this.shopOpen && !this.cutsceneOn && !this.combatOn && !this.externalOn; }

  // ---- dialogue ----

  /** The passage an NPC starts from now, or undefined (silent). Pure: does not mark anything. */
  resolveEntry(npc: string): { file: string; passage: string } | undefined {
    type Cand = { file: string; passage: string; tier: number; priority: number; idx: number };
    const cands: Cand[] = [];
    const collect = (f: StoryFile, tierOf: (overlay: boolean) => number) => {
      for (const name of f.entries) {
        const h = f.passages[name].header;
        if (h.npc === npc) cands.push({ file: f.id, passage: name, tier: tierOf(h.overlay), priority: h.priority, idx: cands.length });
      }
    };
    const chapter = this.state.chapter ? this.bundle.files[this.state.chapter] : undefined;
    if (chapter?.kind === "chapter") collect(chapter, overlay => (overlay ? 0 : 2));
    for (const id of this.bundle.order) if (this.bundle.files[id].kind === "global") collect(this.bundle.files[id], () => 1);
    cands.sort((a, b) => a.tier - b.tier || b.priority - a.priority || a.idx - b.idx);
    for (const c of cands) {
      const h = this.bundle.files[c.file].passages[c.passage].header;
      if (h.once && this.state.once.includes(passageKey(c.file, c.passage))) continue;
      if (!this.guard(h.when, c.file)) continue;
      return { file: c.file, passage: c.passage };
    }
    return undefined;
  }

  /** Start talking to an NPC. view is null when the NPC has no entry (silent). */
  talk(npc: string): StepResult {
    const effects: Effect[] = [];
    this.dlg = null;
    this.windowView = null;
    this.inWindow = false;
    this.windowOpen = false;
    this.refreshQuests(effects);
    const entry = this.resolveEntry(npc);
    if (!entry) { this.settle(effects); return { view: null, effects }; }
    if (this.bundle.files[entry.file].passages[entry.passage].header.once) this.state = markOnce(this.state, passageKey(entry.file, entry.passage));
    return this.step(npc, entry.file, entry.passage, effects);
  }

  /** Test a passage directly, bypassing NPC entry selection. */
  testPassage(file: string, passage: string): StepResult {
    this.dlg = null;
    this.windowView = null;
    this.inWindow = false;
    this.windowOpen = false;
    const target = this.bundle.files[file]?.passages[passage];
    if (!target) return { view: null, effects: [] };
    const effects = this.refreshQuests();
    return this.step(target.header.npc ?? "", file, passage, effects);
  }

  /** Follow choice `index` of the running dialogue (no dialogue or a bad index: nothing happens). */
  choose(index: number): StepResult {
    if (!this.dlg) return { view: this.windowView, effects: [] };
    const c = this.dlg.choices[index];
    if (!c) return { view: this.dlg.view, effects: [] };
    const effects: Effect[] = [];
    this.refreshQuests(effects);
    const result = this.step(this.dlg.npc, c.file, c.passage, effects);
    if (this.inWindow) this.windowView = result.view;
    return result;
  }

  currentView(): DialogueView | null { return this.windowView ?? this.dlg?.view ?? null; }

  /** The host closed the dialogue/window (Esc, walking away): a chapter close that waited for it happens now. */
  endDialogue(): Effect[] {
    const effects: Effect[] = [];
    this.dlg = null;
    this.windowView = null;
    this.inWindow = false;
    this.windowOpen = false;
    this.settle(effects);
    return effects;
  }

  private step(npc: string, file: string, passage: string, effects: Effect[]): StepResult {
    const run = this.newRun(effects, file, passage, !!this.dlg?.view.scene || this.isScene(file, passage));
    this.runPassage(file, passage, run);
    const view = this.viewOf(npc, run);
    this.dlg = view.ended ? null : { npc, choices: run.choices, view };
    if (this.inWindow) {
      this.windowView = view;
      this.windowOpen = true;
    }
    this.settle(effects);
    return { view, effects };
  }

  // ---- events ----

  /** The game raises an event (`enemy_dead tyrant`, `level_exit labirintus`, `item_picked lana_ring`...). */
  dispatch(event: string, arg?: string): Effect[] {
    const effects: Effect[] = [];
    this.queue.push({ event, arg });
    this.settle(effects);
    return effects;
  }

  /** Quest readiness follows the inventory: call after it changed (the engine also does it before every dialogue step). */
  refreshQuests(effects: Effect[] = []): Effect[] {
    for (const [id, st] of Object.entries(this.state.quests)) {
      if (st !== "active" && st !== "ready") continue;
      const found = this.questDef(id);
      const cond = found?.def.readyWhen;
      if (!found || !cond?.expr) continue;
      const next = transitionQuest(this.state, id, evalBool(cond.expr, this.ctx(found.file)) ? "ready" : "unready");
      if (next !== this.state) {
        this.state = next;
        effects.push({ kind: "questChanged", id, state: questState(next, id) });
      }
    }
    return effects;
  }

  /** Debug panel: end the active chapter (quest fates apply) and start `chapter`, skipping every `@next` rule. */
  jumpToChapter(chapter: string): Effect[] {
    const effects: Effect[] = [];
    if (this.bundle.files[chapter]?.kind !== "chapter") return [this.err(`"${chapter}" is not a chapter file`)];
    this.dlg = null;
    this.pending = null;
    if (this.state.chapter) {
      const cur = this.bundle.files[this.state.chapter];
      effects.push({ kind: "chapterEnded", chapter: cur.id, next: chapter });
      this.state = closeChapter(this.state, cur);
    }
    this.state = { ...this.state, ended: false };
    this.startChapter(chapter, effects);
    this.settle(effects);
    return effects;
  }

  /** Debug panel: write any existing variable. scope: "campaign", "chapter" or a global file id. */
  debugSetVar(scope: string, name: string, value: Value): boolean {
    const r = setVarDebug(this.state, scope, name, value);
    if (r.ok) this.state = r.state;
    return r.ok;
  }

  /** Debug panel: set a known quest's state directly (no transition rules); "none" removes it. */
  debugSetQuest(id: string, state: QuestState): boolean {
    if (!this.questDef(id)) return false;
    const quests = { ...this.state.quests };
    if (state === "none") delete quests[id];
    else quests[id] = state;
    this.state = { ...this.state, quests };
    return true;
  }

  // ---- the loop that settles queued events and a pending chapter close ----

  private settle(effects: Effect[]) {
    for (let guard = 0; guard < MAX_SETTLE_STEPS; guard++) {
      this.refreshQuests(effects);
      const ev = this.queue.shift();
      if (ev) { this.processEvent(ev.event, ev.arg, effects); continue; }
      if (this.calm() && this.deferred.length) {
        const d = this.deferred.shift()!;
        this.openWindow(d.file, d.passage, effects);
        continue;
      }
      if (this.pending && !this.dlg && !this.windowOpen) {
        const p = this.pending;
        this.pending = null;
        this.performClose(p.target, effects);
        continue;
      }
      return;
    }
    effects.push(this.err(diagnostic("storyLoop")`Story loop did not settle (events or chapters keep triggering each other)`));
    this.queue = [];
    this.deferred = [];
    this.pending = null;
  }

  private processEvent(event: string, arg: string | undefined, effects: Effect[]) {
    const groups: StoryFile[] = [];
    const chapter = this.state.chapter ? this.bundle.files[this.state.chapter] : undefined;
    if (chapter?.kind === "chapter") groups.push(chapter);
    for (const id of this.bundle.order) if (this.bundle.files[id].kind === "global") groups.push(this.bundle.files[id]);
    type Cand = { file: StoryFile; name: string; group: number; priority: number; idx: number };
    const cands: Cand[] = [];
    groups.forEach((f, group) => {
      f.order.forEach((name, idx) => {
        const p = f.passages[name];
        const on = p.header.on;
        if (!on || on.event !== event || !(p.tags.includes("on") || p.tags.includes("banter"))) return;
        if (on.arg !== undefined && on.arg !== arg) return;
        cands.push({ file: f, name, group, priority: p.header.priority, idx });
      });
    });
    cands.sort((a, b) => a.group - b.group || b.priority - a.priority || a.idx - b.idx);
    for (const c of cands) {
      const p = c.file.passages[c.name];
      const key = passageKey(c.file.id, c.name);
      if (p.header.once && this.state.once.includes(key)) continue;
      if (!this.guard(p.header.when, c.file.id)) continue;
      if ((p.header.window || p.header.scene) && p.tags.includes("on")) {
        if (!this.calm()) { this.deferred.push({ file: c.file.id, passage: c.name }); continue; }
        if (p.header.once) this.state = markOnce(this.state, key);
        this.openWindow(c.file.id, c.name, effects);
        continue;
      }
      if (p.header.once) this.state = markOnce(this.state, key);
      const text = this.runText(c.file.id, c.name, effects);
      if (p.tags.includes("banter")) {
        if (!text) continue;
        effects.push({ kind: "banter", file: c.file.id, passage: c.name, speaker: p.header.speaker, text, reply: this.findReply(c.file, p.header.reply, effects) });
      } else if (text) effects.push({ kind: "text", file: c.file.id, passage: c.name, text });
    }
  }

  /** An `[on]` window: run the passage as a dialogue and tell the host to show it. */
  private openWindow(file: string, passage: string, effects: Effect[]) {
    const p = this.bundle.files[file]?.passages[passage];
    if (!p) { effects.push(this.err(diagnostic("missingRuntimePassage")`No passage "${passage}"`, file)); return; }
    this.inWindow = true;
    this.windowOpen = true;
    const run = this.newRun(effects, file, passage, !!p.header.scene);
    this.runPassage(file, passage, run);
    const view = this.viewOf(p.header.speaker ?? "", run);
    this.windowView = view;
    this.dlg = view.ended ? null : { npc: view.npc, choices: run.choices, view };
    effects.push({ kind: "window", file: view.file, passage: view.passage, text: view.text, choices: view.choices, ended: view.ended, ...(view.scene && { scene: view.scene }) });
  }

  private findReply(f: StoryFile, reply: { id: string; delayMs: number } | undefined, effects: Effect[]) {
    if (!reply) return undefined;
    for (const name of f.banters) {
      const p = f.passages[name];
      if (p.header.speaker !== reply.id || p.header.on) continue;
      if (!this.guard(p.header.when, f.id)) continue;
      const text = this.runText(f.id, name, effects);
      if (text) return { speaker: reply.id, delayMs: reply.delayMs, text };
    }
    return undefined;
  }

  // ---- chapters ----

  private startChapter(id: string, effects: Effect[]) {
    this.state = enterChapter(this.state, id, this.bundle.files[id].vars);
    effects.push({ kind: "chapterStarted", chapter: id });
    this.queue.push({ event: "chapter_start" });
  }

  private performClose(target: string | undefined, effects: Effect[]) {
    const cur = this.state.chapter ? this.bundle.files[this.state.chapter] : undefined;
    if (!cur) return;
    let next: string | undefined;
    if (target !== undefined) {
      if (this.bundle.files[target]?.kind === "chapter") next = target;
      else effects.push(this.err(diagnostic("unknownEndChapter")`@endchapter target "${target}" is not a chapter file`, cur.id));
    } else next = this.pickNext(cur.id);
    if (next === undefined) {
      effects.push({ kind: "chapterBlocked", chapter: cur.id });
      return;
    }
    effects.push({ kind: "chapterEnded", chapter: cur.id, next });
    this.state = closeChapter(this.state, cur);
    if (next === "end") {
      this.state = { ...this.state, ended: true };
      effects.push({ kind: "storyEnded" });
    } else this.startChapter(next, effects);
  }

  /** The campaign's `@next` rules for this chapter, first true wins; "end" or a chapter id, undefined if none matches. */
  private pickNext(chapter: string): string | undefined {
    const camp = this.bundle.campaign ? this.bundle.files[this.bundle.campaign] : undefined;
    if (!camp) return undefined;
    for (const rule of camp.chain) {
      if (rule.chapter !== chapter) continue;
      for (const n of rule.nexts) {
        if (!this.guard(n.when, camp.id)) continue;
        if (n.target === "end" || this.bundle.files[n.target]?.kind === "chapter") return n.target;
      }
    }
    return undefined;
  }

  // ---- running passages ----

  private newRun(effects: Effect[], file: string, passage: string, scene = false): Run {
    return { effects, text: [], choices: [], ended: false, cur: { file, passage }, depth: 0, ...(scene && { scene: { beats: [], taken: 0 } }) };
  }

  private isScene(file: string, passage: string): boolean { return !!this.bundle.files[file]?.passages[passage]?.header.scene; }

  private viewOf(npc: string, run: Run): DialogueView {
    this.takeLines(run);
    return {
      npc,
      file: run.cur.file,
      passage: run.cur.passage,
      text: this.fill(run.text.join("\n").replace(/^\s*\n/, "").trim()),
      choices: run.choices.map(c => ({ label: this.fill(c.label) })),
      ended: run.ended || run.choices.length === 0,
      ...(run.scene && { scene: run.scene.beats }),
    };
  }

  /** The text gathered since the last scene command becomes one beat per line. */
  private takeLines(run: Run) {
    const scene = run.scene;
    if (!scene) return;
    const lines: Extract<SceneBeat, { k: "line" }>[] = [];
    for (const line of run.text.slice(scene.taken).join("\n").split("\n")) {
      let text = this.fill(line.trim());
      // `NAME: text` names the speaker of that line, `NAME (mood): text` how it is said (its portrait)
      const said = /^(\p{Lu}[\p{Lu}\p{N}_-]+)(?:\s+\((\p{Ll}+)\))?:\s+(.+)$/u.exec(text);
      const speaker = said ? said[1].toLowerCase() : scene.speaker;
      const mood = said?.[2]?.normalize("NFD").replace(/\p{M}/gu, "");
      if (said) text = said[3];
      if (!text) continue;
      const last = lines.at(-1);
      // (a timed passage shows what came at one moment together)
      if (scene.timed && last && last.speaker === speaker && last.mood === mood) last.text += `\n${text}`;
      else lines.push({ k: "line", ...(speaker && { speaker }), ...(mood && { mood }), text, ...(scene.timed && { auto: true as const }) });
    }
    scene.beats.push(...lines);
    // (inline Harlowe text is appended to the last entry: give what comes next an untaken one)
    scene.taken = run.text.push("") - 1;
  }

  /** `{name:who}` in a text: the story's name for the character (the id until it has one). */
  private fill(text: string): string {
    return text.replace(/\{name:([\w-]+)\}/g, (_, who: string) => this.state.names?.[who] ?? who);
  }

  private runText(file: string, passage: string, effects: Effect[]): string {
    const run = this.newRun(effects, file, passage);
    this.runPassage(file, passage, run);
    return run.text.join("\n").replace(/^\s*\n/, "").trim();
  }

  private runPassage(fileId: string, name: string, run: Run) {
    const file = this.bundle.files[fileId];
    const p = file?.passages[name];
    if (!p) { run.effects.push(this.err(diagnostic("missingRuntimePassage")`No passage "${name}"`, fileId)); return; }
    run.cur = { file: fileId, passage: name };
    const scene = run.scene;
    const outer = scene && { timed: scene.timed, timers: scene.timers };
    if (scene) {
      scene.speaker = undefined;
      scene.timed = allNodes(p.nodes).some(n => n.k === "after");
      scene.timers = [];
      // as in Twine, a sound loop lasts only while the passage on screen asks for it
      if (file.harlowe) scene.beats.push({ k: "ambient" });
    }
    if (file.harlowe) run.text.push("");
    this.state = markVisited(this.state, passageKey(fileId, name));
    const stopped = this.execNodes(p.nodes, fileId, name, run);
    this.takeLines(run);
    if (scene) {
      if (!stopped) this.runTimers(fileId, name, run);
      Object.assign(scene, outer);
    }
  }

  /** The passage's `(after:)` blocks in time order, with the waits between them; a go-to drops the rest. */
  private runTimers(fileId: string, passage: string, run: Run) {
    const scene = run.scene!;
    const timers = scene.timers!;
    for (let now = 0; timers.length;) {
      timers.sort((a, b) => a.at - b.at);
      const timer = timers.shift()!;
      if (timer.at > now) scene.beats.push({ k: "wait", ms: timer.at - now });
      now = timer.at;
      scene.speaker = undefined;
      scene.timers = timers;
      const before = timers.length;
      const own: Timer[] = [];
      scene.timers = own;
      const stopped = this.execNodes(timer.nodes, fileId, passage, run);
      this.takeLines(run);
      if (stopped) return;
      // (a block inside a block counts from the outer one)
      timers.splice(before, 0, ...own.map(t => ({ at: now + t.at, nodes: t.nodes })));
    }
  }

  /** true = stop the passage (`@end` or a `@goto` ran) */
  private execNodes(nodes: StoryNode[], fileId: string, passage: string, run: Run): boolean {
    for (const n of nodes) {
      switch (n.k) {
        case "text":
          if (n.inline) run.text[run.text.length - 1] += n.text;
          else run.text.push(n.text);
          break;
        case "print":
          if (n.value.expr) run.text[run.text.length - 1] += String(evalExpr(n.value.expr, this.ctx(fileId)));
          break;
        case "setBatch": {
          // Harlowe evaluates every right-hand side before writing any target.
          const ctx = this.ctx(fileId);
          const values = n.edits.map(({ cmd }) => cmd.value.expr && evalExpr(cmd.value.expr, ctx));
          for (const [i, { cmd }] of n.edits.entries()) this.execSet(cmd, fileId, passage, run.effects, values[i]);
          break;
        }
        case "choice": {
          if (n.guard && !this.guard(n.guard, fileId)) break;
          const t = resolveTarget(this.bundle, fileId, n.to);
          if (!t) run.effects.push(this.err(diagnostic("brokenRuntimeLink")`Broken link "${n.label}" -> "${n.to}"`, fileId, passage));
          else run.choices.push({ label: n.label, file: t.file, passage: t.passage });
          break;
        }
        case "after":
          if (run.scene) run.scene.timers!.push({ at: n.ms, nodes: n.nodes });
          else if (this.execNodes(n.nodes, fileId, passage, run)) return true;
          break;
        case "if":
          if (this.execNodes(this.guard(n.cond, fileId) ? n.then : n.else, fileId, passage, run)) return true;
          break;
        case "cmd":
          if (this.exec(n.cmd, fileId, passage, run)) return true;
          break;
      }
    }
    return false;
  }

  private exec(cmd: StoryCommand, fileId: string, passage: string, run: Run): boolean {
    const eff = run.effects;
    switch (cmd.kind) {
      case "end": run.ended = true; eff.push({ kind: "end" }); return true;
      case "shop": eff.push({ kind: "shop", shop: cmd.shop }); break;
      case "lightning": eff.push({ kind: "lightning" }); break;
      case "map": eff.push({ kind: "map", map: cmd.map }); break;
      case "give": case "take": eff.push({ kind: cmd.kind, item: cmd.item, n: cmd.n }); break;
      case "reward": eff.push({ kind: "reward", what: cmd.what, n: cmd.n }); break;
      case "emit":
        eff.push({ kind: "emit", event: cmd.event, arg: cmd.arg });
        this.queue.push({ event: cmd.event, arg: cmd.arg });
        break;
      case "quest": {
        const next = transitionQuest(this.state, cmd.id, cmd.action as QuestAction);
        if (next === this.state) eff.push(this.err(diagnostic("unchangedQuest")`@quest ${cmd.action} ${cmd.id}: the quest is "${questState(this.state, cmd.id)}", nothing changed`, fileId, passage, "warning"));
        else {
          this.state = next;
          eff.push({ kind: "questChanged", id: cmd.id, state: questState(next, cmd.id) });
        }
        break;
      }
      case "endchapter":
        if (!this.pending) this.pending = { target: cmd.target };
        else if (cmd.target !== undefined && this.pending.target === undefined) this.pending = { target: cmd.target };
        break;
      case "goto": {
        const t = resolveTarget(this.bundle, fileId, cmd.target);
        if (!t) { eff.push(this.err(diagnostic("missingGoto")`@goto target "${cmd.target}" does not exist`, fileId, passage)); break; }
        if (run.depth >= MAX_GOTO_DEPTH) { eff.push(this.err(diagnostic("gotoDepth")`@goto chain too deep`, fileId, passage)); break; }
        run.choices = [];
        this.takeLines(run);
        if (cmd.replaceText) { run.text = []; if (run.scene) run.scene.taken = 0; }
        run.depth++;
        this.runPassage(t.file, t.passage, run);
        run.depth--;
        return true;
      }
      case "stat": this.execStat(cmd, fileId, passage, eff); break;
      case "party": this.execParty(cmd, fileId, passage, eff, run); break;
      case "roll": return this.execRoll(cmd, fileId, passage, run);
      case "set": this.execSet(cmd, fileId, passage, eff); break;
      case "black": this.beat(run, { k: "black", on: cmd.on, ms: cmd.ms }); break;
      case "move": this.beat(run, { k: "walk", cells: cmd.cells }); break;
      case "place": this.beat(run, { k: "place", at: cmd.at }); break;
      case "approach": this.beat(run, { k: "approach", target: cmd.target, ...(cmd.away && { away: cmd.away }) }); break;
      case "clear": this.beat(run, { k: "clear" }); break;
      case "image": this.beat(run, { k: "image", ...(cmd.src && { src: cmd.src }), ms: cmd.ms }); break;
      case "hide": this.beat(run, { k: "hide", target: cmd.target, on: cmd.on, ms: 0 }); break;
      case "sfx": this.beat(run, { k: "sfx", id: cmd.id }); break;
      case "wait": this.beat(run, { k: "wait", ms: cmd.ms }); break;
      case "ambient": this.beat(run, { k: "ambient", ...(cmd.id && { id: cmd.id }) }); break;
      case "as":
        this.takeLines(run);
        if (run.scene) run.scene.speaker = cmd.who;
        break;
      case "camera": {
        const pose = cmd.pose === undefined ? undefined : this.bundle.files[fileId].camposes[cmd.pose];
        if (cmd.pose !== undefined && !pose) eff.push(this.err(diagnostic("unknownPose")`Unknown camera pose "${cmd.pose}"`, fileId, passage));
        else this.beat(run, { k: "camera", ...(pose && { pose }), ms: cmd.ms });
        break;
      }
      case "object": this.beat(run, { k: "object", target: cmd.target, move: cmd.move, ms: cmd.ms }); break;
      case "glow": this.beat(run, { k: "glow", ...(cmd.glow && { glow: cmd.glow }), ms: cmd.ms }); break;
      case "glass":
        if (run.scene) this.beat(run, { k: "glass", action: cmd.action, cell: cmd.cell, side: cmd.side, ms: 0 });
        else eff.push(cmd);
        break;
      case "sun":
        if (run.scene) this.beat(run, { k: "sun", amount: cmd.amount, ms: cmd.ms });
        else eff.push({ kind: "sun", amount: cmd.amount, ms: cmd.ms });
        break;
      case "blur": this.beat(run, { k: "blur", amount: cmd.amount, ms: cmd.ms }); break;
      case "name": {
        // `@name who $variable` takes the variable's value
        const variable = /^\$(\w+)$/.exec(cmd.name)?.[1];
        const name = variable ? String(this.ctx(fileId).getVar({ name: variable }) ?? "") : cmd.name;
        if (name) this.state = { ...this.state, names: { ...this.state.names, [cmd.who]: name } };
        break;
      }
      case "unknown": eff.push(this.err(diagnostic("unknownCommand")`Unknown command ${cmd.raw}`, fileId, passage, "warning")); break;
    }
    return false;
  }

  /** outside a scene the presentation commands do nothing */
  private beat(run: Run, beat: SceneBeat) {
    this.takeLines(run);
    run.scene?.beats.push(beat);
  }

  private execSet(cmd: Extract<StoryCommand, { kind: "set" }>, fileId: string, passage: string, eff: Effect[], evaluated?: Value) {
    if (boundItem(this.bundle, this.bundle.files[fileId], cmd.target) !== undefined) {
      eff.push(this.err(diagnostic("boundVariableWrite")`Bound variable "${cmd.target.name}" is read-only`, fileId, passage));
      return;
    }
    const ctx = this.ctx(fileId);
    if (!cmd.value.expr) { eff.push(this.err(diagnostic("badSetExpression")`@set with a malformed expression: ${cmd.value.src}`, fileId, passage)); return; }
    let v = evaluated ?? evalExpr(cmd.value.expr, ctx);
    if (cmd.op !== "=") {
      const cur = ctx.getVar(cmd.target);
      if (typeof cur !== "number" || typeof v !== "number") { eff.push(this.err(diagnostic("setNeedsNumbers")`@set ${cmd.op} needs numbers`, fileId, passage)); return; }
      v = cmd.op === "+=" ? cur + v : cur - v;
    }
    const r = setVar(this.state, cmd.target, v, this.owner(this.bundle.files[fileId]));
    if (r.ok) this.state = r.state;
    else eff.push(this.err(r.error, fileId, passage));
  }

  private execStat(cmd: Extract<StoryCommand, { kind: "stat" }>, fileId: string, passage: string, eff: Effect[]) {
    const stat = normalizeStat(cmd.stat);
    if (!stat) { eff.push(this.err(diagnostic("statUnknown")`Unknown stat "${cmd.stat}": the crew has HP and EN`, fileId, passage)); return; }
    const targets = cmd.who === "active"
      ? [...(this.host.activeCrew?.() ?? [])]
      : cmd.who === "all"
        ? [...(this.host.allCrew?.() ?? [])]
        : [cmd.who];
    if (!targets.length) { eff.push(this.err(diagnostic("statNoCrew")`@stat ${cmd.who}: no crew member matches`, fileId, passage, "warning")); return; }
    for (const who of targets) eff.push({ kind: "stat", who, stat, delta: cmd.delta, ...(cmd.durationMs !== undefined ? { durationMs: cmd.durationMs } : {}) });
  }

  private execParty(cmd: Extract<StoryCommand, { kind: "party" }>, fileId: string, passage: string, eff: Effect[], run: Run) {
    // (in a scene the message comes where the beat falls, not when the passage starts)
    const quiet = cmd.quiet || run.scene ? { quiet: true as const } : {};
    const notice = () => { if (run.scene && !cmd.quiet) this.beat(run, { k: "notice", action: cmd.action, who: cmd.who }); };
    const active = [...(this.host.activeCrew?.() ?? [])];
    const member = this.host.party(cmd.who);
    if (cmd.action === "join") {
      if (member) { eff.push(this.err(diagnostic("partyAlready")`@party join ${cmd.who}: already in the party`, fileId, passage, "warning")); return; }
      if (active.length >= MAX_PARTY) { eff.push(this.err(diagnostic("partyFull")`@party join ${cmd.who}: the party is full`, fileId, passage)); return; }
      eff.push({ kind: "partyJoin", who: cmd.who, ...quiet });
      notice();
      return;
    }
    if (!member) { eff.push(this.err(diagnostic("partyNotMember")`@party leave ${cmd.who}: not in the party`, fileId, passage, "warning")); return; }
    if (active.length <= 1) { eff.push(this.err(diagnostic("partyLast")`@party leave ${cmd.who}: the party must not be empty`, fileId, passage)); return; }
    eff.push({ kind: "partyLeave", who: cmd.who, ...quiet });
    notice();
  }

  /** The check branches like @goto. A bad stat or crew member is an effect (the checker reports the syntax). */
  private execRoll(cmd: Extract<StoryCommand, { kind: "roll" }>, fileId: string, passage: string, run: Run): boolean {
    const stat = normalizeStat(cmd.stat);
    if (!stat) { run.effects.push(this.err(diagnostic("statUnknown")`Unknown stat "${cmd.stat}": the crew has HP and EN`, fileId, passage)); return false; }
    const value = this.host.stat?.(cmd.who, stat);
    if (value === undefined) { run.effects.push(this.err(diagnostic("rollCharacter")`@roll: no crew member "${cmd.who}"`, fileId, passage)); return false; }
    const override = this.options.rollOverride ?? "random";
    const rng = this.options.rng ?? Math.random;
    const roll = override === "success" ? 20 : override === "fail" ? 1 : rollD20(rng);
    const modifier = statModifier(value);
    const success = override === "success" ? true : override === "fail" ? false : resolveCheck(roll, value, cmd.target);
    run.effects.push({ kind: "roll", who: cmd.who, stat, roll, modifier, target: cmd.target, success });
    const t = resolveTarget(this.bundle, fileId, success ? cmd.success : cmd.fail);
    if (!t) { run.effects.push(this.err(diagnostic("rollTarget")`@roll target "${success ? cmd.success : cmd.fail}" does not exist`, fileId, passage)); return false; }
    if (run.depth >= MAX_GOTO_DEPTH) { run.effects.push(this.err(diagnostic("gotoDepth")`@goto chain too deep`, fileId, passage)); return true; }
    run.choices = [];
    run.depth++;
    this.runPassage(t.file, t.passage, run);
    run.depth--;
    return true;
  }

  // ---- helpers ----

  private owner(f: StoryFile): VarOwner { return { fileId: f.id, kind: f.kind, returns: f.returns }; }

  private ctx(fileId: string): ExprContext {
    const file = this.bundle.files[fileId];
    const owner = this.owner(file);
    return {
      getVar: ref => {
        const item = boundItem(this.bundle, file, ref);
        return item === undefined ? readVar(this.state, ref, owner) : this.host.has(item) > 0;
      },
      has: item => this.host.has(item),
      quest: id => questState(this.state, id),
      party: id => this.host.party(id),
      stat: (who, name) => {
        const stat = normalizeStat(name);
        return stat ? this.host.stat?.(who, stat) ?? 0 : 0;
      },
      chapter: () => this.state.chapter ?? "",
      visited: p => {
        const t = resolveTarget(this.bundle, fileId, p);
        return this.state.visited.includes(t ? passageKey(t.file, t.passage) : p);
      },
    };
  }

  /** a missing guard is true; a malformed one is false (the checker reports it) */
  private guard(ref: ExprRef | undefined, fileId: string): boolean {
    if (!ref) return true;
    return ref.expr ? evalBool(ref.expr, this.ctx(fileId)) : false;
  }

  /** the quest's definition: in the active chapter, carried over from a closed one, or in a global file */
  private questDef(id: string): { def: QuestDef; file: string } | undefined {
    const find = (fileId: string | undefined) => {
      const f = fileId ? this.bundle.files[fileId] : undefined;
      const def = f?.quests.find(q => q.id === id);
      return def && f ? { def, file: f.id } : undefined;
    };
    return find(this.state.chapter ?? undefined) ?? find(this.state.carried[id]) ?? this.bundle.order.map(find).find(Boolean);
  }

  private err(issue: string | StoryDiagnostic, file?: string, passage?: string, severity: "error" | "warning" = "error"): Effect {
    return { kind: "error", severity, file, passage, ...(typeof issue === "string" ? { message: issue } : issue) };
  }
}
