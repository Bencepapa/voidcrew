// Point-and-click prototype (see concept/point-and-click-prototype-plan.md):
// one hall, one figure walking where clicked, watched by a camera that turns
// after it only when it nears the edge of the picture. Opened with
// ?mode=adventure; nothing of the other games uses this folder.

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import { DEFAULT_SETTINGS, GameViewport } from "../../components/GameViewport";
import { FREE_MOVE_SPEED, stepFreePose, yawOf, type DoorState, type FreePose } from "../../game/freeMovement";
import { floorHeight, MAPS } from "../../game/map";
import { DIR_VECTOR } from "../../game/movement";
import type { GameMap } from "../../game/types";
import { worldDefaults } from "../../game/worldRenderDefaults";
import type { ExternalView } from "../../render/viewport/externalView";
import { bearingOf, followYaw } from "./followCamera";
import { findPath, type Point } from "./navigation";
import { createPlayerSprite } from "./playerSprite";
import { thingUnder, withinReach, type Thing } from "./props";

// the one camera stands at the map's start, looking the way it faces (so the
// editor's start tool places it); heights in wall heights. deadZone: how much
// of the picture's half width the figure may roam before it turns
const CAMERA = { height: 0.82, back: 0.3, aimDistance: 5, aimHeight: 0.05, fov: 58, deadZone: 0.45, turnTau: 0.35 };
// the figure starts this many cells in front of the camera (or as near as it gets)
const SPAWN_AHEAD = 4;

// the whole hall is in the picture, not just what a walker's eye would reach
const HALL_REACH = 20;
const NO_DOORS: ReadonlySet<string> = new Set();
const DOORS: DoorState = { isOpen: () => false };

export function AdventureApp({ mapId }: { mapId: string }) {
  const map = MAPS[mapId];
  // Tab: the same map in the normal editor
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      e.preventDefault();
      const url = new URL(location.href);
      url.searchParams.set("map", mapId);
      url.searchParams.set("edit", "1");
      location.assign(url);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapId]);
  if (!map) return <p role="alert" className="p-4">Nincs ilyen pálya: {mapId}</p>;
  return <Adventure map={map} />;
}

function Adventure({ map }: { map: GameMap }) {
  const settings = useMemo(
    () => ({ ...worldDefaults(map.world, DEFAULT_SETTINGS), ...map.render, fisheye: 0, bobEnabled: false, viewDistance: HALL_REACH, viewDistanceCap: HALL_REACH, brightness: 1.8 }),
    [map],
  );
  const spawn = useMemo(() => {
    const { cell: c, facing } = map.start;
    const dir = DIR_VECTOR[facing];
    const path = findPath(map, { x: c.x, z: c.y }, { x: c.x + dir.x * SPAWN_AHEAD, z: c.y + dir.y * SPAWN_AHEAD }, DOORS);
    return path.points.at(-1) ?? { x: c.x, z: c.y };
  }, [map]);
  // (facing the camera to begin with)
  const pose = useRef<FreePose>({ x: spawn.x, z: spawn.z, y: floorHeight(map, Math.round(spawn.x), Math.round(spawn.z)), fallSpeed: 0, yaw: yawOf(map.start.facing) + Math.PI });
  // the thing clicked, to say something about once there
  const wanted = useRef<Thing | null>(null);
  const route = useRef<{ points: Point[]; reached: boolean } | null>(null);
  // cells walked since the figure was last drawn
  const moved = useRef(0);
  const camera = useRef<THREE.PerspectiveCamera | null>(null);
  const [cell, setCell] = useState(() => ({ x: Math.round(spawn.x), y: Math.round(spawn.z) }));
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
      const thing = wanted.current;
      wanted.current = null;
      if (thing) {
        const near = withinReach(thing, pose.current.x, pose.current.z);
        if (near) pose.current = { ...pose.current, yaw: bearingOf(pose.current, { x: (thing.minX + thing.maxX) / 2, z: (thing.minZ + thing.maxZ) / 2 }) };
        setMessage(near ? thing.text : "Nem érem el.");
      } else if (!path.reached) setMessage("Nem érem el.");
    }
    const x = Math.round(pose.current.x);
    const y = Math.round(pose.current.z);
    setCell((old) => (old.x === x && old.y === y ? old : { x, y }));
    return pose.current;
  }, [map]);

  const view = useMemo<ExternalView>(() => {
    let sprite: ReturnType<typeof createPlayerSprite> | null = null;
    const target = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.14, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#ffe2a0", transparent: true, opacity: 0.7, depthWrite: false }),
    );
    const dir = DIR_VECTOR[map.start.facing];
    const eye = { x: map.start.cell.x - dir.x * CAMERA.back, z: map.start.cell.y - dir.y * CAMERA.back };
    let yaw = yawOf(map.start.facing);
    return {
      attach(scene, light) {
        sprite = createPlayerSprite("mage1", light);
        scene.add(sprite.mesh, target);
      },
      apply(cam, dt, wallHeight) {
        camera.current = cam;
        if (cam.fov !== CAMERA.fov) {
          cam.fov = CAMERA.fov;
          cam.updateProjectionMatrix();
        }
        const { x, y, z, yaw: heading } = pose.current;
        const halfTan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect;
        const goal = followYaw(yaw, bearingOf(eye, { x, z }), halfTan, CAMERA.deadZone);
        yaw += (goal - yaw) * (1 - Math.exp(-dt / CAMERA.turnTau));
        cam.up.set(0, 1, 0);
        cam.position.set(eye.x, CAMERA.height * wallHeight, eye.z);
        cam.lookAt(eye.x + Math.sin(yaw) * CAMERA.aimDistance, CAMERA.aimHeight * wallHeight, eye.z - Math.cos(yaw) * CAMERA.aimDistance);
        cam.updateMatrixWorld();
        sprite?.update(x, y, z, heading, cam, moved.current, wallHeight);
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
    // a thing in front of the floor spot is what was meant
    const under = thingUnder(map, ray.ray, settings.wallHeight);
    wanted.current = under && under.distance < hit.distanceTo(ray.ray.origin) + 0.2 ? under.thing : null;
    const goal = wanted.current ? { x: (wanted.current.minX + wanted.current.maxX) / 2, z: (wanted.current.minZ + wanted.current.maxZ) / 2 } : { x: hit.x, z: hit.z };
    // (an unreachable spot: as near as it gets, then freeTick says so)
    route.current = findPath(map, pose.current, goal, DOORS);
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
