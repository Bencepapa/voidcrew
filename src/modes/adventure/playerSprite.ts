// The player's figure: an upright sprite from an NPC sheet (the same layout
// the actors use), turned toward the camera about the vertical only.

import * as THREE from "three";
import { ACTOR_TYPES } from "../../game/actors";
import { actorView } from "../../game/actorSheets";
import type { LightSprite } from "../../render/viewport/externalView";

// walk frames per cell walked
const FRAMES_PER_CELL = 5;
// how strongly the figure shows through what covers it
const COVERED_OPACITY = 0.45;

export function createPlayerSprite(sheet: keyof typeof ACTOR_TYPES, light: LightSprite, showCovered = false) {
  const type = ACTOR_TYPES[sheet];
  const loader = new THREE.TextureLoader();
  const folder = `${import.meta.env.BASE_URL}actors/${type.sheet}/`;
  const texture = loader.load(`${folder}diffuse.png`);
  const normals = loader.load(`${folder}normal.png`);
  normals.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  // (lit as an NPC is: the same material and the map's baked light)
  const material = new THREE.MeshStandardMaterial({ map: texture, normalMap: normals, alphaTest: 0.5, roughness: 0.6, metalness: 0.35 });
  light(material, 1, normals);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "adventure-player";
  // the same picture again, drawn only where something is nearer than the
  // figure: it is never lost behind a bush, an arch or a wall
  let covered: THREE.MeshBasicMaterial | undefined;
  if (showCovered) {
    covered = new THREE.MeshBasicMaterial({
      map: texture, color: "#ffd98a", transparent: true, opacity: COVERED_OPACITY,
      // (the cut is made on the alpha with the opacity already in it)
      alphaTest: COVERED_OPACITY / 2,
      depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false,
      // (a touch nearer than the figure itself, so it never counts as its own cover)
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    });
    // (one flat colour in the picture's shape: the dark figure's own colours vanish into foliage)
    covered.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "diffuseColor.a *= texture2D( map, vMapUv ).a;");
    };
    covered.customProgramCacheKey = () => "adventure-covered";
    const ghost = new THREE.Mesh(geometry, covered);
    ghost.renderOrder = 10;
    mesh.add(ghost);
  }
  let walked = 0;

  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      covered?.dispose();
      texture.dispose();
      normals.dispose();
    },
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
      normals.repeat.copy(texture.repeat);
      normals.offset.copy(texture.offset);
    },
  };
}
