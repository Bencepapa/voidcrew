import * as THREE from "three";
import { airFaceKey, type Vent } from "../../game/airRooms";
import { FORCE_DEFAULTS, type Force } from "../../game/forces";
import { DIR_VECTOR } from "../../game/movement";
import { createAirRush } from "../../audio/airRush";
import type { Blocked } from "../../audio/soundField";

const PARTICLES_PER_VENT = 32;
const MAX_PARTICLES = 768;

export function createVenting(group: THREE.Group, wallHeight: number, blocked: Blocked) {
  const rush = createAirRush(blocked);
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const geometry = new THREE.BufferGeometry();
  const points = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const tint = new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", points);
  geometry.setAttribute("color", tint);
  geometry.setDrawRange(0, 0);
  const material = new THREE.PointsMaterial({
    size: 0.022, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  group.add(mesh);
  const forces: Force[] = [];
  let time = 0;

  return {
    update(vents: readonly Vent[], dt: number) {
      time += dt;
      let count = 0;
      forces.length = 0;
      for (const vent of vents) {
        const { cell, side, height, area, air } = vent;
        const direction = DIR_VECTOR[side];
        const x = cell.x + direction.x * 0.51;
        const y = height * wallHeight;
        const z = cell.y + direction.y * 0.51;
        forces.push({ ...FORCE_DEFAULTS, x, y, z, pull: 2 * air });
        // Use the room side of the panel so the hull doesn't occlude its own sound.
        const panel = Math.round(height * 100);
        rush.vent(`${airFaceKey(cell, side)},${panel}`,
          { x: x - direction.x * 0.08, y, z: z - direction.y * 0.08 }, air);
        for (let i = 0; i < PARTICLES_PER_VENT && count < MAX_PARTICLES; i++) {
          const phase = (time * (0.65 + 0.8 * air) + i * 0.618) % 1;
          const along = -1.03 + phase * 1.24;
          const spread = 1 - 0.7 * phase;
          const across = Math.sin(i * 19.7) * 0.31 * spread;
          const up = Math.cos(i * 17.3) * Math.min(0.35, area * wallHeight * 0.25) * spread;
          const shade = Math.min(0.75, air * 1.6) * Math.sin(phase * Math.PI);
          points.setXYZ(count, x + direction.x * along + direction.y * across, y + up, z + direction.y * along - direction.x * across);
          tint.setXYZ(count, shade * 0.7, shade * 0.86, shade);
          count++;
        }
      }
      rush.endFrame();
      mesh.visible = count > 0;
      geometry.setDrawRange(0, count);
      if (count) points.needsUpdate = tint.needsUpdate = true;
      return forces;
    },
    dispose() {
      rush.dispose();
      group.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
