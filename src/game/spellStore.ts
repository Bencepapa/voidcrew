// When each spell can be cast again (game-clock time, see clock.ts; for this page only, like the hands'
// cooldowns). castSpell (useGameState.ts) sets it, the spell book (FantasyBook.tsx) draws the darkening.
import { useSyncExternalStore } from "react";

let readyAt: Readonly<Record<string, { at: number; ms: number }>> = {};
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const spellReadyAt = (id: string): number => readyAt[id]?.at ?? 0;
export const spellCooldown = (id: string): { at: number; ms: number } | undefined => readyAt[id];
export const spellCooldowns = (): Readonly<Record<string, { at: number; ms: number }>> => readyAt;
export function coolSpell(id: string, now: number, ms: number) {
  readyAt = { ...readyAt, [id]: { at: now + ms, ms } };
  for (const listener of listeners) listener();
}
export const useSpellCooldowns = () => useSyncExternalStore(subscribe, () => readyAt);
