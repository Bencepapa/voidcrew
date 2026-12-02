import type { Crewmate } from "./types";

export const levelScope = (seed: number, mapId: string): string => `${seed}|${mapId}`;

export function clearLevelKeys(keys: ReadonlySet<string>, scope: string): Set<string> {
  return new Set([...keys].filter(key => !key.startsWith(`${scope}|`)));
}

export function clearLevelLocks(flags: ReadonlySet<string>, mapId: string): Set<string> {
  const prefix = `unlocked:${mapId}:`;
  return new Set([...flags].filter(flag => !flag.startsWith(prefix)));
}

export function restoreCrew(crew: readonly Crewmate[]): Crewmate[] {
  return crew.map(mate => ({ ...mate, hp: mate.maxHp, en: mate.maxEn }));
}
