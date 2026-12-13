import * as THREE from "three";
import type { OperableBuild } from "./operableModel";

const OFF = "switch_sprite_off";
const ON = "switch_sprite_on";

interface SpriteFrame { map: THREE.Texture; aspect: number }

/** A wall-facing cutout in the same footprint and local space as the operable model. */
export function buildSwitchSprite(
  size: [number, number, number],
  elevation: number,
  wallHeight: number,
  off: SpriteFrame,
  on: SpriteFrame,
  prepare: (material: THREE.MeshStandardMaterial) => void,
): OperableBuild {
  const [width, heightFactor, depth] = size;
  const height = heightFactor * wallHeight;
  const geometries: THREE.BufferGeometry[] = [];
  const group = new THREE.Group();
  group.userData.switchSprite = true;
  group.userData.poseMs = 0;
  const addFrame = (name: string, { map, aspect }: SpriteFrame) => {
    const ratio = aspect > 0 && Number.isFinite(aspect) ? aspect : width / height;
    const geometry = new THREE.PlaneGeometry(Math.min(width, height * ratio), Math.min(height, width / ratio));
    geometries.push(geometry);
    const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
    prepare(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(0, elevation * wallHeight + height / 2, depth / 2);
    group.add(mesh);
    return mesh;
  };
  addFrame(OFF, off);
  if (on.map !== off.map) addFrame(ON, on).visible = false;
  return { group, geometries };
}

export function applySwitchSpritePose(root: THREE.Object3D, on: boolean) {
  const active = root.getObjectByName(ON);
  if (!active) return;
  active.visible = on;
  root.getObjectByName(OFF)!.visible = !on;
}
