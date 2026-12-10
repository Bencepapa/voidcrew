// Point-and-click prototype (see concept/point-and-click-prototype-plan.md):
// one hall, one figure walking where clicked, watched by a camera that turns
// after it only when it nears the edge of the picture. Opened with
// ?mode=adventure; nothing of the other games uses this folder.

import { useCallback, useMemo, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import { DEFAULT_SETTINGS, GameViewport } from "../../components/GameViewport";
import { FREE_MOVE_SPEED, stepFreePose, yawOf, type DoorState, type FreePose } from "../../game/freeMovement";
import { floorHeight } from "../../game/map";
import { parseMap, type MapFile } from "../../game/mapFormat";
import { registerMapWorld } from "../../game/worlds";
import { worldDefaults } from "../../game/worldRenderDefaults";
import type { ExternalView } from "../../render/viewport/externalView";
import { bearingOf, followYaw } from "./followCamera";
import { findPath, type Point } from "./navigation";
import { createPlayerSprite } from "./playerSprite";
import hall from "./hall.json";

const MAP_ID = "adventure-hall";

// the one camera: where it stands (heights in wall heights), what it looks
// at to begin with, and how much of the picture's half width the figure may
// roam before it turns
const CAMERA = { pos: { x: 8.5, y: 0.82, z: 8.3 }, lookAt: { x: 8.5, y: 0.05, z: 3.5 }, fov: 58, deadZone: 0.45, turnTau: 0.35 };

// the whole hall is in the picture, not just what a walker's eye would reach
const HALL_REACH = 20;
const NO_DOORS: ReadonlySet<string> = new Set();
const DOORS: DoorState = { isOpen: () => false };

export function AdventureApp() {
  const map = useMemo(() => {
    registerMapWorld(MAP_ID, "fantasy");
    return parseMap(MAP_ID, hall as unknown as MapFile);
  }, []);
  const settings = useMemo(
    () => ({ ...worldDefaults(map.world, DEFAULT_SETTINGS), ...map.render, fisheye: 0, bobEnabled: false, viewDistance: HALL_REACH, viewDistanceCap: HALL_REACH, brightness: 1.8 }),
    [map],
  );
  const pose = useRef<FreePose>({ x: map.start.cell.x, z: map.start.cell.y, y: floorHeight(map, map.start.cell.x, map.start.cell.y), fallSpeed: 0, yaw: yawOf(map.start.facing) });
  const route = useRef<{ points: Point[]; reached: boolean } | null>(null);
  // cells walked since the figure was last drawn
  const moved = useRef(0);
  const camera = useRef<THREE.PerspectiveCamera | null>(null);
  const [cell, setCell] = useState(() => ({ x: map.start.cell.x, y: map.start.cell.y }));
  const [message, setMessage] = useState("");

  const freeTick = useCallback((dt: number) => {
    const path = route.current;
    if (!path) return pose.current;
    let left = FREE_MOVE_SPEED * dt;
    while (left > 1e-6 && path.points.length) {
      const target = path.points[0];
      const at = pose.current;
      const gap = Math.hypot(target.x - at.x, target.z - at.z);
      if (gap < 0.02) {
        path.points.shift();
        continue;
      }
      const step = Math.min(left, gap);
      const heading = { ...at, yaw: bearingOf(at, target) };
      const next = stepFreePose(heading, { moveX: 0, moveY: step / (FREE_MOVE_SPEED * dt), turn: 0 }, dt, map, DOORS).pose;
      const went = Math.hypot(next.x - at.x, next.z - at.z);
      pose.current = next;
      moved.current += went;
      left -= step;
      // (held back by something the path didn't foresee: give up on it)
      if (went < step * 0.2) path.points.length = 0;
    }
    if (!path.points.length) {
      route.current = null;
      if (!path.reached) setMessage("Nem érem el.");
    }
    const x = Math.round(pose.current.x);
    const y = Math.round(pose.current.z);
    setCell((old) => (old.x === x && old.y === y ? old : { x, y }));
    return pose.current;
  }, [map]);

  const view = useMemo<ExternalView>(() => {
    const sprite = createPlayerSprite("mage1");
    const target = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.14, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#ffe2a0", transparent: true, opacity: 0.7, depthWrite: false }),
    );
    const flat = Math.hypot(CAMERA.lookAt.x - CAMERA.pos.x, CAMERA.lookAt.z - CAMERA.pos.z);
    let yaw = bearingOf(CAMERA.pos, CAMERA.lookAt);
    return {
      apply(cam, scene, dt, wallHeight) {
        camera.current = cam;
        if (sprite.mesh.parent !== scene) scene.add(sprite.mesh, target);
        if (cam.fov !== CAMERA.fov) {
          cam.fov = CAMERA.fov;
          cam.updateProjectionMatrix();
        }
        const { x, y, z, yaw: heading } = pose.current;
        const halfTan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect;
        const goal = followYaw(yaw, bearingOf(CAMERA.pos, { x, z }), halfTan, CAMERA.deadZone);
        yaw += (goal - yaw) * (1 - Math.exp(-dt / CAMERA.turnTau));
        cam.up.set(0, 1, 0);
        cam.position.set(CAMERA.pos.x, CAMERA.pos.y * wallHeight, CAMERA.pos.z);
        cam.lookAt(CAMERA.pos.x + Math.sin(yaw) * flat, CAMERA.lookAt.y * wallHeight, CAMERA.pos.z - Math.cos(yaw) * flat);
        cam.updateMatrixWorld();
        sprite.update(x, y, z, heading, cam, moved.current, wallHeight);
        moved.current = 0;
        const end = route.current?.points.at(-1);
        target.visible = !!end;
        if (end) target.position.set(end.x, floorHeight(map, Math.round(end.x), Math.round(end.z)) * wallHeight + 0.01, end.z);
        return { fx: Math.sin(yaw), fz: -Math.cos(yaw) };
      },
    };
  }, [map]);

  const walkTo = (event: PointerEvent<HTMLDivElement>) => {
    const cam = camera.current;
    if (!cam || event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), cam);
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -pose.current.y * settings.wallHeight);
    const hit = ray.ray.intersectPlane(floor, new THREE.Vector3());
    if (!hit) return;
    setMessage("");
    // (an unreachable spot: as near as it gets, then freeTick says so)
    route.current = findPath(map, pose.current, { x: hit.x, z: hit.z }, DOORS);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black" onPointerDownCapture={walkTo}>
      <GameViewport
        map={map}
        pos={cell}
        dir="N"
        elevation={floorHeight(map, cell.x, cell.y)}
        openDoors={NO_DOORS}
        settings={settings}
        freeTick={freeTick}
        externalView={view}
      />
      {message && (
        <p role="status" className="pointer-events-none absolute inset-x-0 bottom-8 text-center text-lg text-amber-100 drop-shadow">
          {message}
        </p>
      )}
    </div>
  );
}
