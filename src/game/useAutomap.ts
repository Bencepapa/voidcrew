// The party's automap while playing (see automap.ts): the cells seen within AUTOMAP_RADIUS are added
// whenever the party changes cell or a door opens or shuts, and saved (a little later, once things settle).
// `game`: counts the games begun on this page, each with an automap of its own.
import { useEffect, useRef, useState } from "react";
import { AUTOMAP_RADIUS, decodeExplored, emptyExplored, encodeExplored, revealCells, type Explored } from "./automap";
import { getMeta, saveAutomap } from "./meta";
import { visibleCells } from "./visibility";
import type { GameMap, Vec2 } from "./types";

const SAVE_DELAY_MS = 800;

const loadFor = (map: GameMap): Explored => decodeExplored(getMeta().automap?.[map.id], map.width, map.height) ?? emptyExplored(map.width, map.height);

export function useAutomap(map: GameMap, pos: Vec2, openDoors: ReadonlySet<string>, active: boolean, game = 0): Explored | null {
  const [state, setState] = useState(() => ({ id: map.id, game, e: loadFor(map) }));
  const pending = useRef<{ id: string; e: Explored } | null>(null);
  // (another game: what the last one has seen is not to be saved any more. Another map, or this one at another size - an edit: its own automap)
  let current = state;
  if (state.game !== game) pending.current = null;
  if (state.game !== game || state.id !== map.id || state.e.w !== map.width || state.e.h !== map.height) {
    current = { id: map.id, game, e: loadFor(map) };
    setState(current);
  }
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const p = pending.current;
    pending.current = null;
    if (p) saveAutomap(p.id, encodeExplored(p.e));
  };

  useEffect(() => {
    if (!active) return;
    const seen = visibleCells(map, pos.x, pos.y, AUTOMAP_RADIUS, (k) => openDoors.has(k));
    setState((s) => {
      if (s.game !== game || s.id !== map.id || s.e.w !== map.width || s.e.h !== map.height) return s;
      const next = revealCells(s.e, seen);
      if (!next) return s;
      pending.current = { id: map.id, e: next };
      if (!saveTimer.current) saveTimer.current = setTimeout(flush, SAVE_DELAY_MS);
      return { ...s, e: next };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, map, pos.x, pos.y, openDoors, game]);

  // (what is waiting is saved when the page or the map goes)
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.id]);

  return active ? current.e : null;
}
