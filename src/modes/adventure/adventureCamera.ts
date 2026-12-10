import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { yawOf } from "../../game/freeMovement";
import { floorHeight } from "../../game/mapGeometry";
import { DIR_VECTOR } from "../../game/movement";
import type { GameMap } from "../../game/types";
import type { CameraView } from "../../game/adventureCameraTypes";
import { chooseCamera, readAdventureCameras, type CameraSelection } from "./cameraSelection";
import { bearingOf, followYaw } from "./followCamera";

const PAN_SECONDS = 0.8;
const TURN_TAU = 0.35;

export function createAdventureCamera(map: GameMap) {
  const { cell, facing } = map.start;
  const dir = DIR_VECTOR[facing];
  const startYaw = yawOf(facing);
  const x = cell.x - dir.x * 0.3;
  const z = cell.y - dir.y * 0.3;
  const base = floorHeight(map, cell.x, cell.y);
  const fallback: CameraView = {
    id: "start",
    pos: [x, 0.82, z],
    lookAt: [x + Math.sin(startYaw) * 5, 0.05, z - Math.cos(startYaw) * 5],
    fov: 58,
  };
  const cameras = readAdventureCameras(map.cameras);
  let selection: CameraSelection | undefined;
  let view = fallback;
  const eye = new Vector3(...view.pos);
  const aim = new Vector3(...view.lookAt);
  const fromEye = eye.clone();
  const fromAim = aim.clone();
  const toEye = eye.clone();
  const toAim = aim.clone();
  let fov = view.fov;
  let fromFov = fov;
  let elapsed = PAN_SECONDS;
  let aimYaw = startYaw;
  let yawOffset = 0;

  return (camera: PerspectiveCamera, dt: number, wallHeight: number, player: { x: number; z: number }) => {
    const next = chooseCamera(cameras, Math.round(player.x), Math.round(player.z), selection);
    if (next !== selection) {
      view = next?.view ?? fallback;
      toEye.set(...view.pos);
      toAim.set(...view.lookAt);
      if (next?.camera === selection?.camera) {
        fromEye.copy(eye);
        fromAim.copy(aim);
        fromFov = fov;
        elapsed = 0;
      } else {
        eye.copy(toEye);
        aim.copy(toAim);
        fov = view.fov;
        elapsed = PAN_SECONDS;
        yawOffset = 0;
      }
      selection = next;
    }

    if (elapsed < PAN_SECONDS) {
      elapsed = Math.min(elapsed + dt, PAN_SECONDS);
      const t = MathUtils.smoothstep(elapsed, 0, PAN_SECONDS);
      eye.lerpVectors(fromEye, toEye, t);
      aim.lerpVectors(fromAim, toAim, t);
      fov = MathUtils.lerp(fromFov, view.fov, t);
    }

    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const distance = Math.hypot(aim.x - eye.x, aim.z - eye.z);
    if (distance > 0) aimYaw = bearingOf(eye, aim);
    const deadZone = selection ? selection.camera.follow?.deadZoneX : 0.45;
    if (deadZone !== undefined) {
      const yaw = aimYaw + yawOffset;
      const halfTan = Math.tan(MathUtils.degToRad(fov) / 2) * camera.aspect;
      const goal = followYaw(yaw, bearingOf(eye, player), halfTan, deadZone);
      yawOffset += (goal - yaw) * (1 - Math.exp(-dt / TURN_TAU));
    }
    const yaw = aimYaw + yawOffset;
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    camera.up.set(0, 1, 0);
    camera.position.set(eye.x, (base + eye.y) * wallHeight, eye.z);
    camera.lookAt(
      deadZone === undefined ? aim.x : eye.x + fx * distance,
      (base + aim.y) * wallHeight,
      deadZone === undefined ? aim.z : eye.z + fz * distance,
    );
    camera.updateMatrixWorld();
    return { fx, fz };
  };
}
