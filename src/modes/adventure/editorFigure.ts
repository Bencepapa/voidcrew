// The figure while the map is edited: drawn in the editor's view, dragged with
// the mouse, and sent in front of the editor's camera by "play from here".

import * as THREE from "three";
import type { ModeEditor } from "../../addons/gameMode";
import type { DoorState, FreePose } from "../../game/freeMovement";
import { floorHeight } from "../../game/mapGeometry";
import type { GameMap } from "../../game/types";
import { resumeAdventurePose } from "./adventurePose";
import type { Point } from "./navigation";
import { createPlayerSprite } from "./playerSprite";

// how near (cells) the pointer's floor spot must be to take the figure
const GRAB = 0.35;
// where "play from here" puts it when the camera does not look at the floor
const AHEAD = 2;
const LOOK_REACH = 30;

export interface FigureState {
  // the walking view of the map, and its doors
  map: GameMap;
  doors: DoorState;
  pose: FreePose;
  wallHeight: number;
}

// the pose moved to the walkable spot nearest `to`
export function moveFigure({ map, doors, pose }: FigureState, to: Point): FreePose {
  const x = Math.max(-0.4, Math.min(map.width - 0.6, to.x));
  const z = Math.max(-0.4, Math.min(map.height - 0.6, to.z));
  return resumeAdventurePose(map, { ...pose, x, z, y: floorHeight(map, Math.round(x), Math.round(z)) }, doors);
}

export function createFigureEditor(state: () => FigureState | null, move: (pose: FreePose) => void): ModeEditor {
  let camera: THREE.PerspectiveCamera | null = null;
  let figure: THREE.Group | null = null;

  const rayAt = (ndc: THREE.Vector2) => {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera!);
    return ray;
  };
  const floorSpot = (ray: THREE.Raycaster, y: number) => ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());

  return {
    externalView: {
      keepsCamera: true,
      attach(scene, light) {
        const sprite = createPlayerSprite("mage1", light);
        // (seen from above too, where the upright picture is a line)
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.22, 0.3, 32).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: "#ffd25a", transparent: true, opacity: 0.85, depthTest: false }),
        );
        ring.renderOrder = 10;
        figure = new THREE.Group();
        figure.add(sprite.mesh, ring);
        figure.userData.update = (view: THREE.Camera) => {
          const now = state();
          if (!now) return;
          const { pose, wallHeight } = now;
          sprite.update(pose.x, pose.y, pose.z, pose.yaw, view, 0, wallHeight);
          ring.position.set(pose.x, pose.y * wallHeight + 0.01, pose.z);
        };
        scene.add(figure);
        return () => {
          sprite.dispose();
          ring.geometry.dispose();
          ring.material.dispose();
          figure?.removeFromParent();
          figure = null;
          camera = null;
        };
      },
      apply(view) {
        camera = view;
        figure?.userData.update(view);
        const forward = view.getWorldDirection(new THREE.Vector3());
        return { fx: forward.x, fz: forward.z };
      },
    },
    bind(element) {
      let stop = () => {};
      const onDown = (event: PointerEvent) => {
        const now = state();
        const canvas = event.target;
        if (!now || !camera || !figure || event.button !== 0 || !(canvas instanceof HTMLCanvasElement)) return;
        const ndcOf = (at: PointerEvent) => {
          const box = canvas.getBoundingClientRect();
          return new THREE.Vector2(((at.clientX - box.left) / box.width) * 2 - 1, 1 - ((at.clientY - box.top) / box.height) * 2);
        };
        const ray = rayAt(ndcOf(event));
        const floor = floorSpot(ray, now.pose.y * now.wallHeight);
        const near = floor && Math.hypot(floor.x - now.pose.x, floor.z - now.pose.z) <= GRAB;
        if (!near && !ray.intersectObject(figure.children[0], false).length) return;
        event.preventDefault();
        event.stopPropagation();
        // (grabbed anywhere on it: moved by as much as the pointer's floor spot moves)
        const grab = floor ? { x: now.pose.x - floor.x, z: now.pose.z - floor.z } : { x: 0, z: 0 };
        const onMove = (at: PointerEvent) => {
          const current = state();
          if (!current || !camera) return;
          const spot = floorSpot(rayAt(ndcOf(at)), current.pose.y * current.wallHeight);
          if (!spot) return;
          move(moveFigure(current, { x: spot.x + grab.x, z: spot.z + grab.z }));
          figure?.userData.update(camera);
        };
        stop = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", stop);
          window.removeEventListener("pointercancel", stop);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", stop);
        window.addEventListener("pointercancel", stop);
      };
      // (capture, on a parent of the canvas: before the editor's own tools take the press)
      element.addEventListener("pointerdown", onDown, true);
      return () => {
        stop();
        element.removeEventListener("pointerdown", onDown, true);
      };
    },
    playHere() {
      const now = state();
      if (!now || !camera) return;
      const forward = camera.getWorldDirection(new THREE.Vector3());
      const ray = rayAt(new THREE.Vector2());
      const floor = forward.y < -0.2 ? floorSpot(ray, now.pose.y * now.wallHeight) : null;
      const flat = Math.hypot(forward.x, forward.z) || 1;
      const to = floor && floor.distanceTo(camera.position) < LOOK_REACH
        ? floor
        : { x: camera.position.x + (forward.x / flat) * AHEAD, z: camera.position.z + (forward.z / flat) * AHEAD };
      move(moveFigure(now, to));
    },
  };
}
