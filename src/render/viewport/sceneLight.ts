// A story scene's light over the map's (see sceneStageView.ts): left on the camera for the post-process each frame.
import type * as THREE from "three";
import type { SceneGlow } from "../../game/story/storyScene";

type Side = (SceneGlow & { at?: THREE.Vector3 }) | undefined;
export interface SceneLight { from: Side; to: Side; k: number; blur: number }
export interface GlowNumbers { glow: number; threshold: number; rays: number; at?: THREE.Vector3 }

/** What to draw now: a missing value is the map's. The rays' source changes in the middle, faded out and in. */
export function mixGlow(map: GlowNumbers, light: SceneLight | undefined): GlowNumbers {
  if (!light) return map;
  const side = (s: Side) => ({ glow: s?.strength ?? map.glow, threshold: s?.threshold ?? map.threshold, rays: s?.rays ?? map.rays, at: s?.at });
  const a = side(light.from), b = side(light.to);
  const mix = (x: number, y: number) => x + (y - x) * light.k;
  const same = light.from?.source === light.to?.source;
  const now = light.k < 0.5 ? a : b;
  return {
    glow: mix(a.glow, b.glow), threshold: mix(a.threshold, b.threshold),
    rays: same ? mix(a.rays, b.rays) : now.rays * Math.abs(1 - 2 * light.k), at: now.at,
  };
}
