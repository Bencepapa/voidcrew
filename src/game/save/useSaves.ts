// The running game's side of the saves: what a save holds of it, and when it saves itself - on coming to another map, every
// minute, and when the page is left. It does so only while playing (see playMode.ts), and not in a fight.
import { useEffect, useRef } from "react";
import type { ActorState } from "../actors";
import { gameClock } from "../clock";
import { usePlayActive } from "../playMode";
import { canSave as storyCanSave, storyEnabled } from "../story/storyRuntime";
import type { ShipOffer } from "../ships";
import type { GameMap } from "../types";
import type { ShipMood } from "../variation";
import type { RunSave } from "./saveFormat";
import { autosave, setSaveSource } from "./saveGame";

const EVERY_MS = 60_000;
// (one that could not be made is tried again soon)
const RETRY_MS = 5_000;
const ARRIVAL_MS = 4_000;
const FIGHT_MS = 6_000;

interface SavesEnv {
  map: GameMap;
  saveRun: () => RunSave | null;
  // a talk, a window, the base...: nothing to save now
  blocked: boolean;
  urlMap: (map: GameMap) => string;
  mode?: string;
  ship: ShipOffer | null;
  mood: Partial<ShipMood>;
}

/** An enemy that is after the party: a save made now could be one that can't be survived. */
export const inFight = (actors: readonly ActorState[], now: number): boolean =>
  actors.some(a => a.diedAt === null && a.hostile && !a.ally && now - a.lastSeenAt < FIGHT_MS);

export function useSaves(env: SavesEnv) {
  const playing = usePlayActive();
  const latest = useRef({ ...env, playing });
  latest.current = { ...env, playing };
  useEffect(() => {
    setSaveSource(() => {
      const { map, blocked, saveRun, urlMap, mode, ship, mood, playing } = latest.current;
      const run = blocked || (storyEnabled() && !storyCanSave()) ? null : saveRun();
      return run && { world: map.world, mapName: map.name, urlMap: urlMap(map), ...(mode ? { mode } : {}), playing, ship, mood, run };
    });
    return () => setSaveSource(null);
  }, []);

  // (nothing has happened yet while the party stands where the page put it: such a save would only be in the way)
  const first = useRef<string | null>(null);
  const hasSetOff = useRef(false);
  const { id, world } = env.map;
  useEffect(() => {
    if (!playing) return;
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const save = async () => {
      const { blocked, saveRun } = latest.current;
      const run = blocked ? null : saveRun();
      if (!run) return false;
      const place = `${run.map}:${run.pos.x},${run.pos.y}`;
      first.current ??= place;
      hasSetOff.current ||= first.current !== place;
      if (!hasSetOff.current || inFight(run.actors, gameClock.now())) return false;
      return autosave(world).catch(error => { console.warn("[saves] autosave failed:", error); return true; });
    };
    const plan = (ms: number) => {
      timer = setTimeout(async () => {
        const saved = await save();
        if (!gone) plan(saved ? EVERY_MS : RETRY_MS);
      }, ms);
    };
    plan(ARRIVAL_MS);
    const left = () => { if (document.visibilityState === "hidden") void save(); };
    document.addEventListener("visibilitychange", left);
    return () => {
      gone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", left);
    };
  }, [playing, id, world]);
}
