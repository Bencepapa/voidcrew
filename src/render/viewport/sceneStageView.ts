// A story scene's camera and prop moves (see game/story/sceneStage.ts) laid over the frame's view.
import * as THREE from "three";
import { stageBlur, stageCamera, stageEditing, stageGlow, stageHidden, stageObjects } from "../../game/story/sceneStage";
import type { CameraPose, SceneGlow } from "../../game/story/storyScene";
import type { GameMap } from "../../game/types";
import { PROP_TYPES } from "../../game/props";
import { verticalFov } from "./camera";
import { refreshStaticPropPlacement, setStaticPropMoving } from "./staticSceneMatrices";
import type { SceneLight } from "./sceneLight";

/** the party's cell center and facing (unit), and its standing eye's height */
export interface StageBase { x: number; z: number; fx: number; fz: number; eye: number }

export function createSceneStageView({ camera, propObjects, markedProps, getLiveMap, wallHeight, onPropChanged }: {
  camera: THREE.PerspectiveCamera;
  propObjects: ReadonlyMap<number, THREE.Object3D>;
  markedProps: Set<number>;
  getLiveMap(): GameMap;
  wallHeight: number;
  onPropChanged: () => void;
}) {
  const moved = new Map<THREE.Object3D, { position: THREE.Vector3; quaternion: THREE.Quaternion; index: number; marked: boolean }>();
  const kept = new Map<THREE.Object3D, { index: number; marked: boolean }>();
  const missing = new Set<string>();
  const probe = new THREE.PerspectiveCamera();
  const up = new THREE.Vector3(0, 1, 0);
  const at = (base: StageBase, forward: number, side: number) =>
    new THREE.Vector3(base.fx * forward - base.fz * side, 0, base.fz * forward + base.fx * side);

  /** a pose as an eye and a turn; none: the game's, as the camera is now */
  function view(pose: CameraPose | undefined, base: StageBase, fov: number) {
    if (!pose) return { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
    probe.position.copy(at(base, pose.forward, pose.side)).add(new THREE.Vector3(base.x, base.eye + pose.h * wallHeight, base.z));
    const yaw = THREE.MathUtils.degToRad(pose.yaw);
    const pitch = THREE.MathUtils.degToRad(Math.max(-89, Math.min(89, pose.pitch)));
    const fx = base.fx * Math.cos(yaw) - base.fz * Math.sin(yaw);
    const fz = base.fz * Math.cos(yaw) + base.fx * Math.sin(yaw);
    probe.lookAt(probe.position.x + fx * Math.cos(pitch), probe.position.y + Math.sin(pitch), probe.position.z + fz * Math.cos(pitch));
    return { position: probe.position.clone(), quaternion: probe.quaternion.clone(), fov: pose.fov ? verticalFov(pose.fov, camera.aspect) : fov };
  }

  function indexOf(target: string): number {
    const props = getLiveMap().props ?? [];
    const byId = props.findIndex((p) => p.id === target);
    return byId >= 0 ? byId : props.findIndex((p) => p.prop === target);
  }

  /** the middle of a prop on the map, where it is now */
  function spot(target: string | undefined): THREE.Vector3 | undefined {
    if (target === undefined) return undefined;
    const obj = propObjects.get(indexOf(target));
    if (!obj) {
      if (!missing.has(target)) console.warn(`[story] @glow source=${target}: no such prop on this map`);
      missing.add(target);
      return undefined;
    }
    obj.updateWorldMatrix(true, true);
    return new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
  }
  function light(now: number): SceneLight | undefined {
    const blend = stageGlow(now);
    const blur = stageBlur(now);
    if (!blend && !blur) return undefined;
    const side = (glow: SceneGlow | undefined) => glow && { ...glow, at: spot(glow.source) };
    return { from: side(blend?.from), to: side(blend?.to), k: blend?.k ?? 1, blur };
  }

  return function apply(base: StageBase) {
    const now = performance.now();
    const blend = stageCamera(now);
    if (blend && (blend.from || blend.to)) {
      const fov = camera.fov;
      const from = view(blend.from, base, fov);
      const to = view(blend.to, base, fov);
      camera.position.lerpVectors(from.position, to.position, blend.k);
      camera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, blend.k);
      const next = from.fov + (to.fov - from.fov) * blend.k;
      if (Math.abs(next - fov) > 1e-3) {
        camera.fov = next;
        camera.updateProjectionMatrix();
      }
    }
    camera.userData.sceneLight = light(now);
    const staged = !!stageCamera(now) || stageEditing();
    (getLiveMap().props ?? []).forEach((spec, index) => {
      const obj = PROP_TYPES[spec.prop]?.sceneOnly ? propObjects.get(index) : undefined;
      if (!obj) return;
      // (hidden one by one: it leaves its instanced batch)
      markedProps.add(index);
      // (the culling pass runs later in the frame and must not show it again)
      obj.userData.offStage = !staged;
      if (obj.visible !== staged) onPropChanged();
      obj.visible = staged;
    });
    // props the story keeps out of sight (the culling pass must not show them again either)
    const away = new Set<THREE.Object3D>();
    for (const target of stageHidden()) {
      const index = indexOf(target);
      const obj = propObjects.get(index);
      if (!obj) continue;
      if (!kept.has(obj)) kept.set(obj, { index, marked: moved.get(obj)?.marked ?? markedProps.has(index) });
      markedProps.add(index);
      obj.userData.offStage = true;
      if (obj.visible) onPropChanged();
      obj.visible = false;
      away.add(obj);
    }
    for (const [obj, home] of kept) {
      if (away.has(obj)) continue;
      const spec = getLiveMap().props?.[home.index];
      const sceneOnly = spec && PROP_TYPES[spec.prop]?.sceneOnly;
      obj.userData.offStage = !!sceneOnly && !staged;
      obj.visible = !obj.userData.offStage;
      onPropChanged();
      if (!home.marked && !moved.has(obj)) markedProps.delete(home.index);
      kept.delete(obj);
    }
    const live = new Set<THREE.Object3D>();
    for (const [target, move] of stageObjects(now)) {
      const index = indexOf(target);
      const obj = propObjects.get(index);
      if (!obj) {
        if (!missing.has(target)) console.warn(`[story] @object ${target}: no such prop on this map`);
        missing.add(target);
        continue;
      }
      let home = moved.get(obj);
      if (!home) {
        // (a prop that moves leaves its instanced batch)
        moved.set(obj, home = { position: obj.position.clone(), quaternion: obj.quaternion.clone(), index, marked: kept.get(obj)?.marked ?? markedProps.has(index) });
        markedProps.add(index);
        setStaticPropMoving(obj, true);
      }
      live.add(obj);
      obj.position.copy(home.position).add(at(base, move.forward, move.side));
      obj.position.y += move.h * wallHeight;
      obj.quaternion.copy(home.quaternion);
      obj.rotateOnWorldAxis(up, -THREE.MathUtils.degToRad(move.turn));
      obj.rotateOnWorldAxis(new THREE.Vector3(base.fx, 0, base.fz), THREE.MathUtils.degToRad(move.tilt));
      refreshStaticPropPlacement(obj);
      onPropChanged();
    }
    // the scene over: everything back where the map has it
    for (const [obj, home] of moved) {
      if (live.has(obj)) continue;
      obj.position.copy(home.position);
      obj.quaternion.copy(home.quaternion);
      setStaticPropMoving(obj, false);
      onPropChanged();
      if (!home.marked && !kept.has(obj)) markedProps.delete(home.index);
      moved.delete(obj);
    }
  };
}
