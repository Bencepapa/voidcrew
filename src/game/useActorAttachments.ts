import { useCallback, useRef, type RefObject } from "react";
import { actorPresenceRows, deathDrops, rollActorAttachments } from "./actorAttachmentState";
import { ACTOR_TYPES, type ActorState } from "./actors";
import { ITEM_TYPES, type ItemStack } from "./items";
import { clearLevelKeys } from "./levelRestart";
import { attachmentContext } from "./mapEnvironment";
import type { GameMap } from "./types";

interface ActorAttachmentEnv {
  // the rolls of a saved game (read once, at the start)
  saved?: readonly [string, boolean][];
  // a run is on (not the map editor): what NPCs carry is rolled and drops on death
  active: boolean;
  mapRef: RefObject<GameMap>;
  readFlags: () => ReadonlySet<string>;
}

interface Carried {
  type: string;
  present: ReadonlySet<string>;
}

// ids at or above this are not the map's own actors (reinforcements, creatures - see useGameState's actorKey)
const MAP_ACTOR_LIMIT = 1000;
const known = (item: string) => Object.hasOwn(ITEM_TYPES, item);

// What the level's NPCs carry (see actorAttachments.ts): rolled when an actor is first seen alive, keyed by its
// actorKey (deterministic per seed; a spawned NPC by its own spawn key), dropped or gone when it dies.
export function useActorAttachments(env: ActorAttachmentEnv) {
  const envRef = useRef(env);
  envRef.current = env;
  const rolled = useRef(new Map<string, boolean>(env.saved)).current;
  const carried = useRef(new Map<number, Carried>()).current;
  // For the renderer: actor id -> the ids of its type's attachments present on it (alive actors only).
  // The map is updated in place; each actor's set is replaced, never changed.
  const actorAttachmentPresenceRef = useRef<ReadonlyMap<number, ReadonlySet<string>>>(new Map());
  const presence = actorAttachmentPresenceRef.current as Map<number, ReadonlySet<string>>;

  // The actors as they are now: the living ones not rolled yet are rolled, the dead ones carry nothing more.
  const syncActorAttachments = useCallback((actors: readonly ActorState[], keyOf: (id: number) => string) => {
    const { active, mapRef, readFlags } = envRef.current;
    if (!active) {
      carried.clear();
      presence.clear();
      return;
    }
    let ctx: ReturnType<typeof attachmentContext> | undefined;
    for (const a of actors) {
      const was = carried.get(a.id);
      if (a.diedAt !== null) {
        if (was) {
          carried.delete(a.id);
          presence.delete(a.id);
        }
        continue;
      }
      if (was?.type === a.type) continue;
      const map = mapRef.current;
      ctx ??= attachmentContext(map, readFlags());
      const off = a.id < MAP_ACTOR_LIMIT ? map.actors?.[a.id]?.attachOff : undefined;
      const present = rollActorAttachments(
        actorPresenceRows(ACTOR_TYPES[a.type]?.attachments, ACTOR_TYPES[a.type]?.effects), keyOf(a.id), ctx, rolled, off);
      carried.set(a.id, { type: a.type, present });
      if (present.size) presence.set(a.id, present);
      else presence.delete(a.id);
    }
  }, [carried, presence, rolled]);

  // An actor has just died: what it carried falls to the ground ("drop") or is gone ("vanish").
  const actorDeathDrops = useCallback((a: ActorState): ItemStack[] => {
    const was = carried.get(a.id);
    carried.delete(a.id);
    presence.delete(a.id);
    if (!envRef.current.active || !was || was.type !== a.type) return [];
    return deathDrops(ACTOR_TYPES[a.type]?.attachments, was.present, known);
  }, [carried, presence]);

  // The level's actors made anew (another level, a restart): their ids mean other actors now.
  const resetActorAttachments = useCallback(() => {
    carried.clear();
    presence.clear();
  }, [carried, presence]);

  // A new run (no level): every roll forgotten; a level restarted: that level's rolls (rolled again, the same way).
  const clearActorAttachments = useCallback((level?: string) => {
    if (level === undefined) {
      rolled.clear();
    } else {
      const keep = clearLevelKeys(new Set(rolled.keys()), level);
      for (const key of rolled.keys()) if (!keep.has(key)) rolled.delete(key);
    }
    resetActorAttachments();
  }, [rolled, resetActorAttachments]);

  const saveActorAttachments = useCallback(() => [...rolled], [rolled]);

  return { saveActorAttachments, actorAttachmentPresenceRef, syncActorAttachments, actorDeathDrops, resetActorAttachments, clearActorAttachments };
}
