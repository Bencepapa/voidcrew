// The player's figure: an upright sprite from an NPC sheet (the same layout
// the actors use), turned toward the camera about the vertical only.

import * as THREE from "three";
import { ACTOR_TYPES } from "../../game/actors";
import { actorView } from "../../game/actorSheets";

// walk frames per cell walked
const FRAMES_PER_CELL = 5;

export function createPlayerSprite(sheet: keyof typeof ACTOR_TYPES) {
  const type = ACTOR_TYPES[sheet];
  const texture = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}actors/${type.sheet}/diffuse.png`);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const material = new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.5, roughness: 0.9 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "adventure-player";
  let walked = 0;

  return {
    mesh,
    update(x: number, y: number, z: number, yaw: number, camera: THREE.Camera, moved: number, wallHeight: number) {
      const height = type.height * wallHeight;
      mesh.position.set(x, y * wallHeight, z);
      mesh.scale.set(height * (type.cellAspect ?? 1), height, 1);
      const cx = camera.position.x - x;
      const cz = camera.position.z - z;
      mesh.rotation.y = Math.atan2(cx, cz);
      const fx = Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const { col, mirror } = actorView(type, Math.atan2(cx * fz - cz * fx, cx * fx + cz * fz));
      walked = moved > 0 ? walked + moved : 0;
      const row = walked > 0 ? type.walkRows[Math.floor(walked * FRAMES_PER_CELL) % type.walkRows.length] : type.idleRow;
      texture.repeat.set((mirror ? -1 : 1) / type.cols, 1 / type.rows);
      texture.offset.set((col + (mirror ? 1 : 0)) / type.cols, 1 - (row + 1) / type.rows);
    },
  };
}
