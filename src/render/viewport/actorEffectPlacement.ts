import { resolveSocket, type ActorAttachmentOffsets, type ActorEffect, type ActorSocket } from "../../game/actorAttachments";
import { fireLightColor, parseColor } from "../../game/lights";
import { FIRE_LIGHT_INTENSITY, FIRE_LIGHT_RANGE, fireFlicker } from "./lighting";

type PlacementLayout = Parameters<typeof resolveSocket>[1];

export interface EffectFrame {
  col: number;
  row: number;
  mirror: boolean;
  onCeiling: boolean;
}

// A point in an actor quad's local space (world units; +z toward the camera).
export interface LocalPoint {
  x: number;
  y: number;
  z: number;
}

// Where an effect sits on its actor's quad in one sheet frame: its socket's point, moved by the effect's own
// offset (quad fractions, mirrored and turned upside down with the frame). Null where the socket is not shown
// (hidden in this view, a dying or wreck row) - the effect then keeps its last place.
export function effectLocalPoint(
  effect: Pick<ActorEffect, "offset" | "layer">, socket: ActorSocket | undefined, layout: PlacementLayout,
  offsets: ActorAttachmentOffsets | undefined, frame: EffectFrame, parent: { w: number; h: number },
): LocalPoint | null {
  if (!socket) return null;
  const s = resolveSocket(socket, layout, offsets, frame.col, frame.row, frame.mirror, frame.onCeiling);
  if (!s.visible) return null;
  const du = (effect.offset?.u ?? 0) * (s.flip ? -1 : 1);
  const dv = (effect.offset?.v ?? 0) * (s.flipY ? -1 : 1);
  // (a little before the body and what it holds - or behind it, as its socket's anchor is, unless the effect says)
  const behind = effect.layer ? effect.layer === "behind" : s.z < 0;
  const z = behind ? -0.02 : 0.02;
  return { x: (s.x + du) * parent.w, y: (s.y + dv) * parent.h, z };
}

// A local point in the world: the quad stands at `at`, turned by `yaw` about the vertical (three.js rotation.y).
export function effectWorldPoint(at: LocalPoint, yaw: number, local: LocalPoint): LocalPoint {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return {
    x: at.x + local.x * cos + local.z * sin,
    y: at.y + local.y,
    z: at.z - local.x * sin + local.z * cos,
  };
}

// Whether an NPC's effects burn: alive and really there - not dying or dead, not playing dead, not in a vent, not a
// ghost (an NPC still to come, shown faded in the editor).
export function effectsLit(actor: {
  diedAt: number | null; ghost?: boolean; inVentUntil?: number | null; playingDead?: boolean;
}): boolean {
  return actor.diedAt === null && !actor.ghost && !actor.inVentUntil && !actor.playingDead;
}

// A torch's flame is a small fire: its light's share of a map fire's (FIRE_LIGHT_*) and its flames' size.
export const TORCH_FIRE_SIZE = 0.35;
export const TORCH_FLAME_LIFE = 0.35;
// a plain light (a lantern, a wand's tip): its brightness and reach at intensity 1
export const EFFECT_LIGHT_INTENSITY = 1.4;
export const EFFECT_LIGHT_RANGE = 2;
const EFFECT_LIGHT_COLOR = 0xfff0d0;

export interface EffectLight {
  color: number;
  // before the flicker
  intensity: number;
  range: number;
  // how much it flickers (0: steady, 1: like a fire)
  flicker: number;
}

// The light an effect gives (a smoke gives none). `scale`: the actor's size factor.
export function effectLight(effect: Pick<ActorEffect, "kind" | "color" | "intensity" | "range" | "flicker">, scale = 1): EffectLight | null {
  if (effect.kind === "smoke") return null;
  const strength = effect.intensity ?? 1;
  if (effect.kind === "flame") {
    const size = Math.sqrt(TORCH_FIRE_SIZE * scale);
    return {
      color: fireLightColor({ color: effect.color }),
      intensity: FIRE_LIGHT_INTENSITY * strength * size,
      range: effect.range ?? FIRE_LIGHT_RANGE * size,
      flicker: effect.flicker ?? 1,
    };
  }
  return {
    color: parseColor(effect.color) ?? EFFECT_LIGHT_COLOR,
    intensity: EFFECT_LIGHT_INTENSITY * strength,
    range: effect.range ?? EFFECT_LIGHT_RANGE * Math.sqrt(scale),
    flicker: effect.flicker ?? 0,
  };
}

// Its brightness at `now` (ms): a fire's flicker, as much of it as the effect asks for.
export function effectLightLevel(light: EffectLight, now: number, seed: number): number {
  if (light.flicker <= 0) return light.intensity;
  return light.intensity * Math.max(0, 1 + light.flicker * (fireFlicker(now, seed) - 1));
}
