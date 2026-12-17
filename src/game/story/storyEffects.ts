// Applying the engine's Effect[] to the game, in the order the engine returned them.
// The target is injected (the live one is in storyRuntime.ts) so the order and the routing stay testable.
import type { StoryGameBridge } from "./storyGameBridge";
import type { Effect } from "./storyEngine";
import type { StoryStat } from "./storyCrew";
import type { QuestState } from "./state";
import type { SceneBeat } from "./storyScene";

export interface StoryEffectTarget {
  give(item: string, n: number): void;
  take(item: string, n: number): void;
  reward(what: string, n: number): void;
  /** `shop` is the id (undefined: the NPC's own, the caller knows it) */
  shop(shop: string | undefined): void;
  /** the running dialogue is over: the host may close its box (the view already says `ended`) */
  end(): void;
  /** a story beat (an `[on]` handler's text) */
  text(text: string): void;
  /** a party remark, with the second voice that answers after `reply.delayMs` */
  banter(speaker: string | undefined, text: string, reply?: { speaker: string; delayMs: number; text: string }): void;
  chapterStarted(chapter: string): void;
  chapterEnded(chapter: string, next: string): void;
  storyEnded(): void;
  chapterBlocked(chapter: string): void;
  questChanged(id: string, state: QuestState): void;
  emit(event: string, arg?: string): void;
  /** `@map`: travel there as soon as the talk, shop or scene is over */
  map(map: string): void;
  /** `@lightning`: one strike on the map */
  lightning(): void;
  glass: StoryGameBridge["glass"];
  sun(amount: number, ms: number): void;
  stat(who: string, stat: StoryStat, delta: number, durationMs?: number): void;
  partyJoin(who: string, quiet?: boolean): void;
  partyLeave(who: string, quiet?: boolean): void;
  roll(who: string, stat: StoryStat, roll: number, modifier: number, target: number, success: boolean): void;
  window(file: string, passage: string, text: string, choices: { label: string }[], ended: boolean, scene?: SceneBeat[]): void;
  error(effect: Extract<Effect, { kind: "error" }>): void;
}

/** Run the effects top to bottom; every effect is routed exactly once. */
export function applyStoryEffects(effects: readonly Effect[], target: StoryEffectTarget): void {
  for (const e of effects) {
    switch (e.kind) {
      case "give": target.give(e.item, e.n); break;
      case "take": target.take(e.item, e.n); break;
      case "reward": target.reward(e.what, e.n); break;
      case "shop": target.shop(e.shop); break;
      case "end": target.end(); break;
      case "text": target.text(e.text); break;
      case "banter": target.banter(e.speaker, e.text, e.reply); break;
      case "questChanged": target.questChanged(e.id, e.state); break;
      case "chapterStarted": target.chapterStarted(e.chapter); break;
      case "chapterEnded": target.chapterEnded(e.chapter, e.next); break;
      case "storyEnded": target.storyEnded(); break;
      case "chapterBlocked": target.chapterBlocked(e.chapter); break;
      case "emit": target.emit(e.event, e.arg); break;
      case "sun": target.sun(e.amount, e.ms); break;
      case "glass": target.glass(e.action, e.cell, e.side); break;
      case "lightning": target.lightning(); break;
      case "map": target.map(e.map); break;
      case "stat": target.stat(e.who, e.stat, e.delta, e.durationMs); break;
      case "partyJoin": target.partyJoin(e.who, e.quiet); break;
      case "partyLeave": target.partyLeave(e.who, e.quiet); break;
      case "roll": target.roll(e.who, e.stat, e.roll, e.modifier, e.target, e.success); break;
      case "window": target.window(e.file, e.passage, e.text, e.choices, e.ended, e.scene); break;
      case "error": target.error(e); break;
    }
  }
}

/** Whether the effects changed the inventory or credits (quest readiness may follow). */
export const touchesInventory = (effects: readonly Effect[]): boolean =>
  effects.some((e) => e.kind === "give" || e.kind === "take" || e.kind === "reward");
