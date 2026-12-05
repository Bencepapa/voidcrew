// Party membership: which of a world's crew are with the party (at most four), persisted in the meta.
// Leaving benches a member (the game keeps its stats and equipment); joining brings it back into a free slot.
// The party is never empty. Pure: the caller stores the result (saveParty in meta.ts).
import { crewOf, startingCrew } from "./crew";
import type { WorldId } from "./worlds";

export const MAX_PARTY = 4;

/** Every crew id of a world (the ones the story may name). */
export const knownCrew = (world: WorldId): string[] => crewOf(world).map((c) => c.id);

/** The union of both worlds' crew, for checkers that do not know the world. */
export const allKnownCrew = (): string[] => [...knownCrew("scifi"), ...knownCrew("fantasy")];

/** A saved party cleaned against the roster: known ids only, no duplicates, at most four. Empty: the world's starting party. */
export function normalizeParty(world: WorldId, ids: readonly string[] | undefined): string[] {
  const roster = knownCrew(world);
  const out: string[] = [];
  for (const id of ids ?? []) if (roster.includes(id) && !out.includes(id)) out.push(id);
  return out.length ? out.slice(0, MAX_PARTY) : (startingCrew[world] ?? roster).slice(0, MAX_PARTY);
}

/** Add a member to a party of `roster`; null when the id is unknown, already present, or the party is full. */
export function joinPartyFor(roster: readonly string[], party: readonly string[], who: string): string[] | null {
  if (!roster.includes(who)) return null;
  if (party.includes(who)) return null;
  if (party.length >= MAX_PARTY) return null;
  return [...party, who];
}

/** Bench a member; null when the id is not in the party or it is the last one. */
export function leavePartyOf(party: readonly string[], who: string): string[] | null {
  if (!party.includes(who)) return null;
  if (party.length <= 1) return null;
  return party.filter((id) => id !== who);
}

export const joinParty = (world: WorldId, party: readonly string[], who: string) => joinPartyFor(knownCrew(world), party, who);
export const leaveParty = (party: readonly string[], who: string) => leavePartyOf(party, who);
