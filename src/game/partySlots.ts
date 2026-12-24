// Where each party member stands on the fantasy screen's four places (2 x 2: slots 0, 1 the front row, 2, 3 the
// back row; even slots the left column, odd the right). The party array's order is only the join order (hotkeys,
// story); the slot is the member's own place, so two members may stand in any two places, a melee one in front and
// a shooter behind, or side by side. Not saved: a member without a (free) chosen place takes the first free one.
import { useSyncExternalStore } from "react";

export const SLOTS = 4;

// the slot of each id, in order: its chosen one when free and valid, otherwise the first free slot
export function assignSlots(ids: readonly string[], chosen: Readonly<Record<string, number>>): number[] {
  const taken = new Set<number>();
  const out: (number | null)[] = ids.map((id) => {
    const s = chosen[id];
    if (Number.isInteger(s) && s >= 0 && s < SLOTS && !taken.has(s)) {
      taken.add(s);
      return s;
    }
    return null;
  });
  let next = 0;
  return out.map((s) => {
    if (s !== null) return s;
    while (taken.has(next)) next++;
    taken.add(next);
    return next;
  });
}

// whom an enemy's blow can reach: a melee one only the front row (slots 0, 1) while anyone stands there
export function reachable<T extends { id: string; hp: number }>(crew: readonly T[], slots: readonly number[], melee: boolean): T[] {
  const standing = crew.map((c, i) => ({ c, slot: slots[i] })).filter(({ c }) => c.hp > 0);
  const front = melee ? standing.filter(({ slot }) => slot < 2) : [];
  return (front.length ? front : standing).map(({ c }) => c);
}

// the choices after dragging `id` to `slot`: it takes the place (whoever stood there goes to its old place)
export function moveToSlot(ids: readonly string[], chosen: Readonly<Record<string, number>>, id: string, slot: number): Record<string, number> {
  const now = assignSlots(ids, chosen);
  const from = now[ids.indexOf(id)];
  if (from === undefined || slot < 0 || slot >= SLOTS || from === slot) return Object.fromEntries(ids.map((m, i) => [m, now[i]]));
  return Object.fromEntries(ids.map((m, i) => [m, m === id ? slot : now[i] === slot ? from : now[i]]));
}

let chosen: Record<string, number> = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const slotsOf = (ids: readonly string[]): number[] => assignSlots(ids, chosen);
export function placeMember(ids: readonly string[], id: string, slot: number): void {
  chosen = moveToSlot(ids, chosen, id, slot);
  emit();
}
export function resetSlots(): void {
  chosen = {};
  emit();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
// re-render when a member is moved
export function useSlotsRevision(): Record<string, number> {
  return useSyncExternalStore(subscribe, () => chosen);
}
