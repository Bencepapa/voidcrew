import * as THREE from "three";
import type { ActorSpec, GameMap } from "../../game/types";
import { waypointCells } from "./waypointCells";

const BLUE = 0x379bff;
const LABEL_HEIGHT = 0.2;
const ignoreRaycast = () => {};

function makeLabel(text: string) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = "bold 30px sans-serif";
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 18;
  canvas.height = 44;
  ctx.fillStyle = "#102645";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = font;
  ctx.fillStyle = "#a9d8ff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, depthWrite: false, fog: false, allowOverride: false,
  }));
  label.raycast = ignoreRaycast;
  return { label, aspect: canvas.width / canvas.height };
}

export function createWaypointMarkers(
  group: THREE.Group, camera: THREE.PerspectiveCamera, wallHeight: number, floorLift: number,
) {
  const overlay = new THREE.Group();
  overlay.visible = false;
  overlay.userData.noSightCull = true;
  group.add(overlay);
  const geometry = new THREE.RingGeometry(0.13, 0.21, 32);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ color: BLUE, fog: false, allowOverride: false });
  const labels: ReturnType<typeof makeLabel>[] = [];
  let patrol: ActorSpec["patrol"] | undefined;
  let heights: GameMap["floorHeights"] | undefined;

  function clear() {
    for (const { label } of labels) {
      label.material.map?.dispose();
      label.material.dispose();
    }
    labels.length = 0;
    overlay.clear();
  }

  function update(map: GameMap, selected: number | null, visible: boolean, format: (n: number) => string) {
    overlay.visible = visible;
    if (!visible) return;
    const next = selected === null ? undefined : map.actors?.[selected]?.patrol;
    if (next !== patrol || (next?.length && heights !== map.floorHeights)) {
      patrol = next;
      heights = map.floorHeights;
      clear();
      for (const { x, y, height, numbers } of waypointCells(map, patrol ?? [])) {
        const plate = new THREE.Mesh(geometry, material);
        plate.raycast = ignoreRaycast;
        const floor = height * wallHeight + floorLift;
        plate.position.set(x, floor, y);
        const entry = makeLabel(numbers.map(format).join(" / "));
        entry.label.position.set(x, floor + 0.13, y + 0.26);
        labels.push(entry);
        overlay.add(plate, entry.label);
      }
    }
    for (const { label, aspect } of labels) {
      const size = LABEL_HEIGHT * Math.max(1, camera.position.distanceTo(label.position) / 7);
      label.scale.set(size * aspect, size, 1);
    }
  }

  function dispose() {
    clear();
    group.remove(overlay);
    geometry.dispose();
    material.dispose();
  }

  return { update, dispose };
}
