// The live game's side of the story's crew commands (@stat, @party) and stat queries.
// useGameState registers it; storyRuntime asks it through the StoryHost and applies the effects.
// No React, no DOM: a small bridge so the pure engine and a test host stay possible.
import type { WindowAction, WindowFace } from "../windowGlass";
import type { Crewmate } from "../types";
import type { StoryStat } from "./storyCrew";
import type { ScenePlace } from "./storyScene";

export interface StoryGameBridge {
  /** the active party, in slots */
  crew(): readonly Crewmate[];
  /** a stat of an active or benched crewmate */
  stat(who: string, stat: StoryStat): number | undefined;
  /** apply immediately; a positive `durationMs` (play time) queues the reverse */
  changeStat(who: string, stat: StoryStat, delta: number, durationMs?: number): void;
  join(who: string): boolean;
  leave(who: string): boolean;
  /** the party steps up to `cells` cells forward (stops at a wall, a drop, a door); how many it did */
  walk(cells: number): number;
  /** put the party on a cell of this map; false, and it stays, where nobody can stand */
  place(at: ScenePlace): boolean;
  approach(uid: string, away?: boolean): void;
  glass(action: WindowAction, cell: WindowFace["cell"], side: WindowFace["side"]): void;
}

let bridge: StoryGameBridge | null = null;

export const setStoryGameBridge = (next: StoryGameBridge | null) => { bridge = next; };
export const getStoryGameBridge = (): StoryGameBridge | null => bridge;
