import * as THREE from "three";
import { profWork } from "./frameProfiler";
import { propShadowAppearance } from "../../game/propShadow";
import type { PropType } from "../../game/props";
import { PropBillboard } from "./propBillboard";

class PropShadow extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  override raycast() {}
}

const shadowName = "propContactShadow";
export const propShadowMesh = (root: THREE.Object3D) => root.getObjectByName(shadowName) as PropShadow | undefined;

declare global {
  interface Window {
    __voidcrewOldPropShadows?: boolean;
  }
}

const oldShadowsInUrl = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("oldPropShadows");
export const useOldPropShadows = () => import.meta.env.DEV
  ? window.__voidcrewOldPropShadows ?? oldShadowsInUrl
  : oldShadowsInUrl;

interface PlacedPropShadow {
  matrix: THREE.Matrix4;
  opacity: number;
  legacy?: PropShadow;
}

const placedShadows = new WeakMap<THREE.Object3D, PlacedPropShadow>();
export const getPlacedPropShadow = (root: THREE.Object3D) => placedShadows.get(root);
const unitShadowBounds = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5));
const shadowBounds = new THREE.Box3();
const shadowWorld = new THREE.Matrix4();

export function expandByPropShadow(bounds: THREE.Box3, root: THREE.Object3D) {
  const shadow = placedShadows.get(root);
  if (shadow && !shadow.legacy) {
    shadowWorld.multiplyMatrices(root.matrixWorld, shadow.matrix);
    bounds.union(shadowBounds.copy(unitShadowBounds).applyMatrix4(shadowWorld));
  }
}

export function expandByPropModel(bounds: THREE.Box3, root: THREE.Object3D, camera?: THREE.Camera) {
  root.updateWorldMatrix(true, false);
  for (const child of root.children) {
    if (child instanceof PropBillboard) child.expandBounds(bounds, camera);
    else if (root.userData.propBillboard && child instanceof THREE.LOD) {
      for (const { object } of child.levels) if (object instanceof PropBillboard) object.expandBounds(bounds, camera);
    } else if (child.name !== shadowName) bounds.expandByObject(child);
  }
  return bounds;
}

export function createPropShadows() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const radius = size / 2;
  const gradient = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  gradient.addColorStop(0, "rgba(0,0,0,1)");
  gradient.addColorStop(0.55, "rgba(0,0,0,0.85)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, allowOverride: false });

  return {
    geometry, material,
    add(root: THREE.Group, type: PropType) {
      if (!propShadowAppearance(type)) return;
      root.userData.propContactShadow = true;
    },
    bind(root: THREE.Object3D) {
      if (!root.userData.propContactShadow) return;
      const placed: PlacedPropShadow = { matrix: new THREE.Matrix4(), opacity: 0 };
      if (import.meta.env.DEV || oldShadowsInUrl) {
        const shadow = new PropShadow(geometry, material.clone());
        shadow.name = shadowName;
        root.add(shadow);
        placed.legacy = shadow;
      }
      placedShadows.set(root, placed);
    },
    dispose() {
      material.dispose();
      geometry.dispose();
      texture.dispose();
    },
  };
}

const shadowScale = new THREE.Vector3();

export const placePropShadow = profWork("shadowPlacement", (root: THREE.Object3D, type: PropType, elevation: number, floorOffset: number) => {
  const shadow = placedShadows.get(root);
  if (!shadow) return;
  const appearance = propShadowAppearance(type, elevation, root.scale.y);
  const legacy = shadow.legacy;
  shadow.opacity = appearance?.opacity ?? 0;
  if (legacy) legacy.visible = !!appearance && useOldPropShadows();
  if (!appearance) return;
  const y = floorOffset / root.scale.y;
  // The billboard shader turns only the quad. Cancel placement yaw on its ground shadow.
  const yaw = root.userData.propBillboard ? -root.rotation.y : 0;
  shadowScale.set(appearance.width, 1, appearance.depth);
  shadow.matrix.makeRotationY(yaw).scale(shadowScale).setPosition(0, y, 0);
  if (legacy) {
    legacy.position.y = y;
    legacy.rotation.y = yaw;
    legacy.scale.copy(shadowScale);
    legacy.material.opacity = appearance.opacity;
  }
});
