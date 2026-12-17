import type { ActorType } from "./actors";
import { NEUTRAL_CALM_MS } from "./neutralActors";

const parts: ActorType["parts"] = {
  head: { label: "HEAD", zone: [0.2, 0.3, 0.8, 0.68] },
  torso: { label: "BODY", zone: [0.2, 0.56, 0.8, 0.88] },
  armL: { label: "WING", zone: [0, 0.2, 0.49, 0.85] },
  armR: { label: "WING", zone: [0.51, 0.2, 1, 0.85] },
  legs: { label: "LEGS", zone: [0.2, 0.88, 0.8, 1] },
};

const flight = {
  cols: 5, cellAspect: 96 / 128, idleRow: 0, walkRows: [1, 2],
  waitMs: 200, attackCooldownMs: 1300, falloff: 0, alertMs: 6000, parts, crits: [],
  tactics: { shotPauseMs: 300, retreat: [0, 0], seeksCover: false, advance: false, closesIn: true, minRange: 1 },
} satisfies Partial<ActorType>;

export const BUILTIN_CREATURES = {
  raven: {
    ...flight, name: "A raven", sheet: "raven", rows: 5,
    height: 0.8, body: { headroom: 0.46, step: 0.2 }, eyeHeight: 0.32, elevation: 0.85,
    moveMs: 520, dieRows: [3], wreckRow: 3, callRow: 4, shootRow: 4,
    restCall: "raven-caw", neutral: { calmMs: NEUTRAL_CALM_MS }, melee: true,
    hp: 9, damage: [1, 3], attackRange: 1, accuracy: 0.65,
    sight: 6, fieldOfView: 160, huntSight: 8, hearing: 4,
  },
  butterfly: {
    ...flight, name: "A butterfly", sheet: "butterfly", rows: 3,
    height: 0.27, body: { headroom: 0.2, step: 0.2 }, eyeHeight: 0.11, elevation: 0.52,
    moveMs: 740, ambient: true, passive: { fleeMs: 7000, fleeSpeed: 2.2 },
    hp: 1, damage: [0, 0], attackRange: 0, accuracy: 0,
    sight: 0, fieldOfView: 0, huntSight: 0, hearing: 0,
  },
  wisp: {
    name: "A will-o'-the-wisp", sheet: "wisp",
    cols: 1, rows: 1, cellAspect: 1, idleRow: 0, walkRows: [0],
    height: 0.3, body: { headroom: 0.2, step: 0.2 }, eyeHeight: 0.15, elevation: 0.6,
    moveMs: 420, waitMs: 2600,
    ambient: true, passive: { fleeMs: 7000, fleeSpeed: 2.2 }, wisp: true,
    hp: 1, damage: [0, 0], attackRange: 0, attackCooldownMs: 1e9, accuracy: 0, falloff: 0,
    sight: 0, fieldOfView: 0, huntSight: 0, hearing: 0, alertMs: 0,
    tactics: { shotPauseMs: 0, retreat: [0, 0], seeksCover: false, advance: false, minRange: 0 },
    parts: {
      head: { label: "GLOW", zone: [0.3, 0.3, 0.7, 0.7] },
      torso: { label: "GLOW", zone: [0.3, 0.3, 0.7, 0.7] },
      armL: { label: "GLOW", zone: [0.3, 0.3, 0.7, 0.7] },
      armR: { label: "GLOW", zone: [0.3, 0.3, 0.7, 0.7] },
      legs: { label: "GLOW", zone: [0.3, 0.3, 0.7, 0.7] },
    },
    crits: [],
  },
  salamander: {
    name: "An albino salamander", sheet: "salamander",
    cols: 5, rows: 3, cellAspect: 64 / 48, idleRow: 0, walkRows: [1, 2],
    height: 0.18, body: { headroom: 0.12, step: 0.08 }, eyeHeight: 0.07,
    // short dashes (a fast step or two) between long rests on the ground
    moveMs: 140, waitMs: 4200,
    ambient: true, passive: { fleeMs: 7000, fleeSpeed: 2.2 }, salamander: true,
    hp: 1, damage: [0, 0], attackRange: 0, attackCooldownMs: 1e9, accuracy: 0, falloff: 0,
    sight: 0, fieldOfView: 0, huntSight: 0, hearing: 0, alertMs: 0,
    tactics: { shotPauseMs: 0, retreat: [0, 0], seeksCover: false, advance: false, minRange: 0 },
    parts: {
      head: { label: "HEAD", zone: [0.1, 0.55, 0.9, 0.95] },
      torso: { label: "BODY", zone: [0.15, 0.3, 0.85, 0.75] },
      armL: { label: "LEG", zone: [0, 0.55, 0.35, 1] },
      armR: { label: "LEG", zone: [0.65, 0.55, 1, 1] },
      legs: { label: "TAIL", zone: [0.1, 0, 0.9, 0.45] },
    },
    crits: [],
  },
} satisfies Record<string, ActorType>;
