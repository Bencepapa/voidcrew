// Loads a prop's GLB (PropType kind "model") with three's GLTFLoader and fits
// it into the prop's box. A file is read and parsed once per page load; every
// build gets its own objects and materials over the shared geometry.

import * as THREE from "three";
import { fitModel } from "../../game/propModel";

// where a draft's bytes come from ("draft:<key>" refs, see editor/propModelStore.ts)
let draftSource: (ref: string) => Promise<ArrayBuffer | undefined> = async () => undefined;
export function setDraftModelSource(source: typeof draftSource) {
  draftSource = source;
}

export async function readModelBytes(ref: string): Promise<ArrayBuffer> {
  if (ref.startsWith("draft:")) {
    const data = await draftSource(ref);
    if (!data) throw new Error(`Missing model draft ${ref}`);
    return data;
  }
  // (a bundled file's path is under the app's base; a published one is a full address)
  const response = await fetch(/^(https?|blob):/.test(ref) ? ref : import.meta.env.BASE_URL + ref);
  if (!response.ok) throw new Error(`Model ${ref}: HTTP ${response.status}`);
  return response.arrayBuffer();
}

export async function parseModel(data: ArrayBuffer): Promise<THREE.Group> {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  return (await new GLTFLoader().parseAsync(data, "")).scene;
}

const parsed = new Map<string, Promise<THREE.Group>>();
function sharedScene(ref: string) {
  let scene = parsed.get(ref);
  if (!scene) {
    scene = readModelBytes(ref).then(parseModel);
    parsed.set(ref, scene);
    // (a failed load is tried again next time)
    scene.catch(() => parsed.delete(ref));
  }
  return scene;
}

export const materialTextures = (material: THREE.Material) =>
  Object.values(material).filter((value): value is THREE.Texture => value instanceof THREE.Texture);

export interface ModelObject {
  object: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
}

/** The model standing centred on y = 0, turned by `yaw` degrees and fitted into `size` (world units). */
export async function buildModelObject(ref: string, size: readonly [number, number, number], yaw = 0): Promise<ModelObject> {
  const content = (await sharedScene(ref)).clone(true);
  const materials = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const geometries = new Set<THREE.BufferGeometry>();
  const unwanted: THREE.Object3D[] = [];
  content.traverse((object) => {
    if (object instanceof THREE.Light || object instanceof THREE.Camera) unwanted.push(object);
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    const own = (source: THREE.Material) => {
      let copy = materials.get(source);
      if (!copy) {
        // (an unlit material would glow in the dark: everything is lit like the rest of the room)
        copy = source instanceof THREE.MeshStandardMaterial
          ? source.clone()
          : new THREE.MeshStandardMaterial({ map: (source as THREE.MeshBasicMaterial).map, color: (source as THREE.MeshBasicMaterial).color, roughness: 1 });
        // (nothing to reflect here: a fully metallic surface would be black)
        copy.metalness = Math.min(copy.metalness, 0.3);
        materials.set(source, copy);
      }
      return copy;
    };
    object.material = Array.isArray(object.material) ? object.material.map(own) : own(object.material);
  });
  for (const object of unwanted) object.removeFromParent();

  const turned = new THREE.Group();
  turned.rotation.y = THREE.MathUtils.degToRad(yaw);
  turned.add(content);
  turned.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(turned);
  const { scale, offset } = fitModel(bounds.min.toArray(), bounds.max.toArray(), size);
  const object = new THREE.Group();
  object.scale.setScalar(scale);
  object.position.fromArray(offset);
  object.add(turned);
  return { object, materials: [...materials.values()], geometries: [...geometries] };
}
