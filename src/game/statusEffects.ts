import { useSyncExternalStore } from "react";

// The crew's status effects (poison, bleeding, burning, a shield, slowness, a stun): each is a kind that lasts until
// a game-clock time. Poison, bleeding and burning hurt every second; a shield adds to the crewmate's armour. A small
// store, so the screens draw them; nothing here is saved (they wear off within seconds).

export type EffectKind = "poison" | "bleed" | "burn" | "shield" | "slow" | "stun";
export interface Effect { kind: EffectKind; until: number; power: number }

export const EFFECT_INFO: Record<EffectKind, { glyph: string; hurts: boolean }> = {
  poison: { glyph: "☠", hurts: true },
  bleed: { glyph: "🩸", hurts: true },
  burn: { glyph: "🔥", hurts: true },
  shield: { glyph: "🛡", hurts: false },
  slow: { glyph: "🐌", hurts: false },
  stun: { glyph: "💫", hurts: false },
};

// what an enemy's hit may leave on the one it hits (by actor type): the chance, kind, how long (ms), how strong
export const INFLICTS: Record<string, { kind: EffectKind; chance: number; ms: number; power: number }> = {
  wolf1: { kind: "bleed", chance: 0.3, ms: 6000, power: 1 },
  goblin1: { kind: "bleed", chance: 0.15, ms: 5000, power: 1 },
  goblin2: { kind: "poison", chance: 0.3, ms: 8000, power: 1 },
  ogre1: { kind: "stun", chance: 0.2, ms: 2500, power: 0 },
  zombie1: { kind: "poison", chance: 0.25, ms: 8000, power: 1 },
  skeleton1: { kind: "slow", chance: 0.2, ms: 5000, power: 0 },
};
export const FIRE_EFFECT = { kind: "burn" as EffectKind, ms: 5000, power: 1 };

let effects = new Map<string, Effect[]>();
const listeners = new Set<() => void>();
const emit = () => { effects = new Map(effects); listeners.forEach((l) => l()); };

export const effectsOf = (id: string): readonly Effect[] => effects.get(id) ?? [];

// a new effect; the same kind already there is renewed (the longer end, the stronger power)
export function addEffect(id: string, kind: EffectKind, now: number, ms: number, power = 1) {
  const list = (effects.get(id) ?? []).filter((e) => e.until > now);
  const old = list.find((e) => e.kind === kind);
  const next: Effect = { kind, until: Math.max(now + ms, old?.until ?? 0), power: Math.max(power, old?.power ?? 0) };
  effects.set(id, [...list.filter((e) => e !== old), next]);
  emit();
}

// every second: the effects that have run out go; the rest that hurt say how much (id, kind, damage)
export function tickEffects(now: number): { id: string; kind: EffectKind; damage: number }[] {
  const hurt: { id: string; kind: EffectKind; damage: number }[] = [];
  let changed = false;
  for (const [id, list] of effects) {
    const alive = list.filter((e) => e.until > now);
    if (alive.length !== list.length) { effects.set(id, alive); changed = true; }
    for (const e of alive) if (EFFECT_INFO[e.kind].hurts) hurt.push({ id, kind: e.kind, damage: e.power });
  }
  if (changed) emit();
  return hurt;
}

export const hasEffect = (id: string, kind: EffectKind, now: number) => effectsOf(id).some((e) => e.kind === kind && e.until > now);
export const shieldOf = (id: string, now: number) => effectsOf(id).filter((e) => e.kind === "shield" && e.until > now).reduce((sum, e) => sum + e.power, 0);
export function clearEffects(id?: string) {
  if (id === undefined) effects = new Map(); else effects.delete(id);
  emit();
}

export const useEffects = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => effects);