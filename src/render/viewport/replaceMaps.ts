import type * as THREE from "three";

export const MAP_SLOTS = ["map", "normalMap", "emissiveMap", "roughnessMap", "metalnessMap", "displacementMap"] as const;

// Every material showing one of the old textures shows the one that takes its place, in the same slot.
export function replaceMaps(materials: Iterable<THREE.Material>, next: ReadonlyMap<THREE.Texture, THREE.Texture>) {
  for (const material of materials) {
    const maps = material as Partial<Record<typeof MAP_SLOTS[number], THREE.Texture | null>>;
    for (const slot of MAP_SLOTS) {
      const to = maps[slot] && next.get(maps[slot]);
      if (to) maps[slot] = to;
    }
  }
}
