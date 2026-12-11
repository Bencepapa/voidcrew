import * as THREE from "three";
import type { ResolvedFloorOperableAppearance } from "../../game/floorOperableAppearance";
import type { OperableFloorSurface } from "../operableModel";
import { sharedImage } from "../sharedImages";
import { isTextureSetId } from "../textureSets";
import { cutOperableTile, type FloorOpening } from "./floorOperableGeometry";
import type { createReliefGeometry } from "./reliefGeometry";
import type { WallKit } from "./walls";

export interface FloorOperableInput {
  appearance: ResolvedFloorOperableAppearance;
  opening: FloorOpening;
  floorSet?: string;
}

export function createOperableFloorSurface(deps: {
  floorGeo: THREE.BufferGeometry;
  floorMat: THREE.MeshStandardMaterial;
  sideMaterial: THREE.MeshStandardMaterial;
  floorDepth: number;
  isRelief: boolean;
  floorKitFor: (id: import("../textureSets").TextureSetId) => WallKit;
  buildRelief: ReturnType<typeof createReliefGeometry>["buildRelief"];
  kitTexture: (url: string) => THREE.Texture;
  geometries: THREE.BufferGeometry[];
  ownMaterials: THREE.MeshStandardMaterial[];
}) {
  const imageMaterials = new Map<string, THREE.MeshStandardMaterial>();
  return async ({ appearance, opening, floorSet }: FloorOperableInput): Promise<OperableFloorSurface> => {
    const kit = isTextureSetId(floorSet) ? deps.floorKitFor(floorSet) : undefined;
    const relief = kit && deps.isRelief
      ? await deps.buildRelief(kit, { height: 1, flushEdges: false, floorEdges: true, depth: deps.floorDepth })
      : null;
    const source = relief?.geometry ?? deps.floorGeo;
    const geometry = cutOperableTile(source, opening, appearance.gap);
    deps.geometries.push(geometry);
    let material = kit?.wallMat ?? deps.floorMat;
    const texture = appearance.texture;
    if (isTextureSetId(texture)) {
      material = deps.floorKitFor(texture).wallMat;
    } else {
      const url = texture && sharedImage(texture)?.url;
      if (url) {
        let imageMaterial = imageMaterials.get(url);
        if (!imageMaterial) {
          const map = deps.kitTexture(url);
          map.colorSpace = THREE.SRGBColorSpace;
          imageMaterial = new THREE.MeshStandardMaterial({ map, roughness: 1 });
          imageMaterials.set(url, imageMaterial);
          deps.ownMaterials.push(imageMaterial);
        }
        material = imageMaterial;
      }
    }
    return {
      appearance, opening, geometry, source, sideMaterial: deps.sideMaterial,
      material: kit && relief ? [material, kit.sideMat] : material,
    };
  };
}
