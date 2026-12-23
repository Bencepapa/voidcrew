// The fantasy behaviour templates of the Asset Manager (see actorStats.ts): what sort of creature an NPC is, not one
// of the code's own NPCs. Every value of a behaviour is here, the looks are the NPC's.
import type { ActorTactics, ActorType } from "./actors";

export type FantasyBehaviour = "beast" | "packBeast" | "vermin" | "flyer" | "human" | "goblin" | "undead";

// hand to hand: it closes in and stays there (a short stop as it strikes)
const melee = (shotPauseMs: number): ActorTactics =>
  ({ shotPauseMs, retreat: [0, 0], seeksCover: false, advance: false, closesIn: true, minRange: 1 });

type Values = Pick<ActorType, "hp" | "damage" | "moveMs" | "attackCooldownMs"> & Partial<ActorType>;
const fighter = (pauseMs: number, values: Values): Partial<ActorType> => ({
  waitMs: 1800, attackRange: 1, accuracy: 0.85, falloff: 0, sight: 5, fieldOfView: 130, huntSight: 8, hearing: 2, alertMs: 10000,
  tactics: melee(pauseMs), melee: true, ...values,
});

export const FANTASY_BEHAVIOURS: Record<FantasyBehaviour, Partial<ActorType>> = {
  // a bear, a boar, a big spider: strong, but it knows when it has had enough; company is nothing to it
  beast: fighter(400, { hp: 42, damage: [5, 9], moveMs: 800, attackCooldownMs: 1700, hearing: 3, morale: { breaksAt: 0.4, perAlly: 0, fleeMs: 7000 } }),
  // a wolf: alone it runs early, in a pack hardly ever
  packBeast: fighter(350, { hp: 28, damage: [4, 7], moveMs: 600, attackCooldownMs: 1300, sight: 6, fieldOfView: 150, huntSight: 9, hearing: 3,
    morale: { breaksAt: 0.6, perAlly: 0.2, fleeMs: 7000 }, kin: "wolf" }),
  // small spiders, rats: weak and quick, brave only as a swarm
  vermin: fighter(250, { hp: 14, damage: [1, 3], moveMs: 650, attackCooldownMs: 1200, accuracy: 0.8, hearing: 3,
    morale: { breaksAt: 0.7, perAlly: 0.25, fleeMs: 5000 }, kin: "vermin" }),
  // a bird, a bat: it strikes in passing and cannot stop in the air; at peace it looks for a perch
  flyer: fighter(120, { hp: 12, damage: [1, 4], moveMs: 520, attackCooldownMs: 1900, accuracy: 0.75, sight: 6, fieldOfView: 200, huntSight: 9, hearing: 3,
    morale: { breaksAt: 0.5, perAlly: 0.1, fleeMs: 6000 }, kin: "flyer", restless: true }),
  // a bandit, a guard: fairly brave, more so among their own
  human: fighter(400, { hp: 34, damage: [3, 7], moveMs: 850, attackCooldownMs: 1600, morale: { breaksAt: 0.3, perAlly: 0.1, fleeMs: 7000 }, kin: "human" }),
  goblin: fighter(350, { hp: 26, damage: [3, 6], moveMs: 700, attackCooldownMs: 1400, morale: { breaksAt: 0.5, perAlly: 0.12, fleeMs: 6000 }, kin: "goblin" }),
  // a skeleton, a mummy, a zombie: slow, and nothing frightens it
  undead: fighter(400, { hp: 36, damage: [4, 8], moveMs: 1150, attackCooldownMs: 1800, sight: 5, hearing: 2, alertMs: 14000, fearless: true }),
};

// The uploaded NPCs from before there was a choice: what they are, until their own definition says so. (Anything else
// uploaded is harmless; `neutral`: it leaves the party alone until it is hurt.)
const KNOWN: Record<string, { behaviour: string; neutral?: true }> = {
  "fantasy_actor_3a1eff2e-47ab-4c34-a1e8-56a51de5c7b2": { behaviour: "vermin" }, // Spider Yellow
  "fantasy_actor_15e79d19-b533-4a65-9fa6-586af9340769": { behaviour: "beast" }, // Spider Giant 01
};
const KNOWN_BY_NAME: [RegExp, { behaviour: string; neutral?: true }][] = [
  [/^Skeleton 0\d$/, { behaviour: "undead" }], [/^Forest Bandit /, { behaviour: "human" }], [/^Wolf Forest/, { behaviour: "packBeast" }],
  [/^Bat Forest$/, { behaviour: "flyer", neutral: true }], [/^Dark Mage$/, { behaviour: "mage1" }],
];

/** What an uploaded NPC does whose definition names no behaviour. One given a damage is meant to fight. */
export function impliedBehaviour(id: string, name: string, damage?: readonly [number, number]): { behaviour: string; neutral?: true } | undefined {
  if (!id.startsWith("fantasy_")) return undefined;
  return KNOWN[id] ?? KNOWN_BY_NAME.find(([pattern]) => pattern.test(name))?.[1] ?? (damage && damage[1] > 0 ? { behaviour: "human" } : undefined);
}
