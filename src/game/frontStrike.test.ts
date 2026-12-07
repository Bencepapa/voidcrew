// Run: npx tsx src/game/frontStrike.test.ts
import assert from "node:assert/strict";
import { resolveFrontStrike } from "./frontStrike";
import type { ActorState } from "./actors";
import type { Weapon } from "./combat";
import { combatEn } from "../i18n/en/combat";

// the English words, filled in
const say = (key: keyof typeof combatEn, values: Record<string, string | number> = {}) =>
  combatEn[key].replace(/\{(\w+)\}/g, (_, k: string) => String(values[k]));

const wolf = { id: 7, type: "wolf", hp: 20, diedAt: null, stunnedUntil: 0, hitAt: -1e9 } as unknown as ActorState;
const weapon: Weapon = { name: "Spear", kind: "shot", amount: [5, 5], cooldownMs: 1000, range: 5, accuracy: 0.9, falloff: 0.1 };
const base = {
  actors: [wolf], weapon, melee: false, mateName: "SKELETON", nameOf: () => "wolf",
  afterHit: (a: ActorState) => a, cover: 1, now: 100, say,
};
const at = (distance: number) => ({ kind: "actor" as const, actor: 7, distance, cell: { x: 0, y: 0 } });

// a hit: the torso's plain damage
{
  const r = resolveFrontStrike({ ...base, attack: at(1), random: () => 0 });
  assert.equal(r.hits, 1);
  assert.equal(r.actors[0].hp, 15);
  assert.match(r.logs[0].text, /hits the wolf for 5 \(90%\)/);
}
// a miss: the chance (falloff with distance) decides
{
  const r = resolveFrontStrike({ ...base, attack: at(3), random: () => 0.75 });
  assert.equal(r.hits, 0, "0.75 >= 70% at three cells");
  assert.equal(r.actors[0].hp, 20);
  assert.match(r.logs[0].text, /misses the wolf \(70%\)/);
  assert.equal(resolveFrontStrike({ ...base, attack: at(1), random: () => 0.75 }).hits, 1, "but lands at one cell (90%)");
}
// cover lowers it
assert.equal(resolveFrontStrike({ ...base, attack: at(1), cover: 0.5, random: () => 0.6 }).hits, 0);
// a burst rolls each shot, and stops at the kill
{
  const r = resolveFrontStrike({ ...base, weapon: { ...weapon, burst: 5, amount: [8, 8] }, attack: at(1), random: () => 0 });
  assert.equal(r.hits, 3);
  assert.equal(r.killed, true);
  assert.notEqual(r.actors[0].diedAt, null);
}
// nobody there: a swing at the air, a missile into a wall
assert.match(resolveFrontStrike({ ...base, melee: true, attack: { kind: "nothing", distance: 1, cell: { x: 0, y: 0 } } }).logs[0].text, /swings at the air/);
assert.match(resolveFrontStrike({ ...base, attack: { kind: "blocked", hit: "wall", distance: 2, cell: { x: 0, y: 0 } } }).logs[0].text, /hits the wall/);

console.log("frontStrike: ok");
