import * as THREE from "three";
import type { TextureSetId } from "../textureSets";
import type { WallKit } from "./walls";
import type { createStructuralSurfaces } from "./structuralSurfaces";
import type { createReliefGeometry } from "./reliefGeometry";

interface StructuralTilesContext {
  track: <T>(work: Promise<T> | (() => Promise<T>)) => Promise<T>;
  isRelief: boolean;
  floorKits: Map<TextureSetId, WallKit>;
  ceilingKits: Map<TextureSetId, WallKit>;
  floorDepth: number;
  floorGeo: THREE.PlaneGeometry;
  placeFloors: ReturnType<typeof createStructuralSurfaces>["placeFloors"];
  placeCeilings: ReturnType<typeof createStructuralSurfaces>["placeCeilings"];
  floorStrips: THREE.Mesh[];
  buildRelief: ReturnType<typeof createReliefGeometry>["buildRelief"];
  farReliefLevels: ReturnType<typeof createReliefGeometry>["farReliefLevels"];
}

export function createStructuralTiles({
  track, isRelief, floorKits, ceilingKits, floorDepth, floorGeo,
  placeFloors, placeCeilings, floorStrips, buildRelief, farReliefLevels,
}: StructuralTilesContext) {
  for (const ceilingKit of ceilingKits.values()) {
    if (isRelief) {
      track(
        buildRelief(ceilingKit, { height: 1, flushEdges: false }).then(async (relief) => [
          relief,
          relief ? await farReliefLevels(ceilingKit, { height: 1, flushEdges: false }) : [],
        ] as const),
      )
        .then(([relief, far]) => relief && placeCeilings(relief.geometry, far, ceilingKit, true))
        .catch((err) => console.error("Relief ceiling build failed:", err));
    } else {
      placeCeilings(floorGeo, [], ceilingKit, false);
    }
  }

  let floorTop = 0;
  for (const floorKit of floorKits.values()) {
    if (isRelief) {
      track(
        buildRelief(floorKit, { height: 1, flushEdges: false, floorEdges: true, depth: floorDepth }).then(async (relief) => [
          relief,
          relief ? await farReliefLevels(floorKit, { height: 1, flushEdges: false, floorEdges: true, depth: floorDepth }) : [],
        ] as const),
      )
        .then(([relief, far]) => {
          if (!relief) return;
          placeFloors(relief.geometry, far, [floorKit.wallMat, floorKit.sideMat], floorKit.slots);
          // keep the strips above the highest floor relief
          floorTop = Math.max(floorTop, relief.maxZ);
          for (const strip of floorStrips) strip.position.y = strip.userData.floorY + floorTop + 0.003;
        })
        .catch((err) => console.error("Relief floor build failed:", err));
    } else {
      placeFloors(floorGeo, [], floorKit.wallMat, floorKit.slots);
    }
  }

}
