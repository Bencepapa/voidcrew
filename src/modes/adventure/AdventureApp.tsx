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
import { loadSharedForMap } from "../../editor/guestShared";
import { resolveStartupMap } from "../../editor/mapUrl";
import { loadBuiltinAssets } from "../../editor/sharedBuiltinIndex";
import type { ExternalView } from "../../render/viewport/externalView";
import { bearingOf, followYaw } from "./followCamera";
import { findPath, type Point } from "./navigation";
import { createPlayerSprite } from "./playerSprite";
import { duskLook, duskSkyTint, sunCommandAt, SUNSET_SECONDS } from "./sunset";
import { fantasyArt } from "../../components/fantasy/fantasyArt";
import { nearestThing, thingUnder, walkMap, withinReach, type Thing } from "./props";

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
  // the map as the editor opens it: a newer version saved to the shared store
  // wins over the one in the build (null: still looking; undefined: none)
  const [map, setMap] = useState<GameMap | null | undefined>(null);
  useEffect(() => {
    let off = false;
    const query = new URLSearchParams(location.search);
    query.set("map", mapId);
    void resolveStartupMap(query)
      .catch((error) => {
        console.warn("[shared] could not load the map:", error);
        return MAPS[mapId];
      })
      .then((found) => {
        if (!off) setMap(found);
      });
    return () => {
      off = true;
    };
  }, [mapId]);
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
  // the shared textures the map names that the build doesn't carry
  useEffect(() => {
    if (map) void loadBuiltinAssets().then(() => loadSharedForMap(map)).catch(console.warn);
  }, [map]);
  if (map === null) return <p className="p-4">Betöltés…</p>;
  if (!map) return <p role="alert" className="p-4">Nincs ilyen pálya: {mapId}</p>;
  return <Adventure map={map} />;
}

function Adventure({ map }: { map: GameMap }) {
  const settings = useMemo(
    () => ({ ...worldDefaults(map.world, DEFAULT_SETTINGS), ...map.render, fisheye: 0, bobEnabled: false, viewDistance: HALL_REACH, viewDistanceCap: HALL_REACH, brightness: 1.8 }),
    [map],
  );
  const walk = useMemo(() => walkMap(map), [map]);
  // the loose items picked up
  const [taken, setTaken] = useState<ReadonlySet<number>>(() => new Set());
  const spawn = useMemo(() => {
    const { cell: c, facing } = map.start;
    const dir = DIR_VECTOR[facing];
    const path = findPath(walk, { x: c.x, z: c.y }, { x: c.x + dir.x * SPAWN_AHEAD, z: c.y + dir.y * SPAWN_AHEAD }, DOORS);
    return path.points.at(-1) ?? { x: c.x, z: c.y };
  }, [map, walk]);
  // (facing the camera to begin with)
  const pose = useRef<FreePose>({ x: spawn.x, z: spawn.z, y: floorHeight(map, Math.round(spawn.x), Math.round(spawn.z)), fallSpeed: 0, yaw: yawOf(map.start.facing) + Math.PI });
  // the thing clicked, to say something about once there
  const wanted = useRef<Thing | null>(null);
  const route = useRef<{ points: Point[]; reached: boolean } | null>(null);
  // cells walked since the figure was last drawn
  const moved = useRef(0);
  const camera = useRef<THREE.PerspectiveCamera | null>(null);
  const [cell, setCell] = useState(() => ({ x: Math.round(spawn.x), y: Math.round(spawn.z) }));
  // what is on the parchment; it goes by itself
  const [message, setNote] = useState<{ text: string; seconds: number } | null>(null);
  const setMessage = useCallback((text: string, seconds?: number) => {
    // (with no timeout of its own: long enough to read)
    setNote(text ? { text, seconds: seconds ?? Math.max(3, text.length / 12) } : null);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setNote(null), message.seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [message]);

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
      const next = stepFreePose(heading, { moveX: 0, moveY: step / (FREE_MOVE_SPEED * dt), turn: 0 }, dt, walk, DOORS).pose;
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
        if (near) pose.current = { ...pose.current, yaw: bearingOf(pose.current, thing.goal) };
        setMessage(near ? thing.text : "Nem érem el.", near ? thing.seconds : undefined);
        const item = thing.item;
        if (near && item !== undefined) setTaken((old) => new Set([...old, item]));
      } else if (!path.reached) setMessage("Nem érem el.");
    }
    const x = Math.round(pose.current.x);
    const y = Math.round(pose.current.z);
    setCell((old) => (old.x === x && old.y === y ? old : { x, y }));
    return pose.current;
  }, [map, walk]);

  // Space: look at whatever is at hand
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      e.preventDefault();
      const thing = nearestThing(map, pose.current.x, pose.current.z, settings.wallHeight, taken);
      if (!thing) return;
      setMessage(thing.text, thing.seconds);
      const item = thing.item;
      if (item !== undefined) setTaken((old) => new Set([...old, item]));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [map, settings, taken]);

  const view = useMemo<ExternalView>(() => {
    let sprite: ReturnType<typeof createPlayerSprite> | null = null;
    const target = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.14, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#ffe2a0", transparent: true, opacity: 0.7, depthWrite: false }),
    );
    const dir = DIR_VECTOR[map.start.facing];
    const eye = { x: map.start.cell.x - dir.x * CAMERA.back, z: map.start.cell.y - dir.y * CAMERA.back };
    let yaw = yawOf(map.start.facing);
    // how far the sun has gone towards dusk, and where it is heading
    let dusk = 0;
    let duskGoal = 0;
    const base = floorHeight(map, map.start.cell.x, map.start.cell.y);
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
        cam.position.set(eye.x, (base + CAMERA.height) * wallHeight, eye.z);
        cam.lookAt(eye.x + Math.sin(yaw) * CAMERA.aimDistance, (base + CAMERA.aimHeight) * wallHeight, eye.z - Math.cos(yaw) * CAMERA.aimDistance);
        cam.updateMatrixWorld();
        sprite?.update(x, y, z, heading, cam, moved.current, wallHeight);
        moved.current = 0;
        const end = route.current?.points.at(-1);
        target.visible = !!end;
        if (end) target.position.set(end.x, floorHeight(map, Math.round(end.x), Math.round(end.z)) * wallHeight + 0.01, end.z);
        const sun = sunCommandAt(map, { x: Math.round(x), y: Math.round(z) });
        if (sun) duskGoal = sun === "down" ? 1 : 0;
        const before = dusk;
        const step = dt / SUNSET_SECONDS;
        dusk += Math.max(-step, Math.min(step, duskGoal - dusk));
        const look = dusk > 0 || before > 0 ? duskLook(settings, dusk) : undefined;
        return { fx: Math.sin(yaw), fz: -Math.cos(yaw), look, skyTint: look && duskSkyTint(settings, dusk) };
      },
    };
  }, [map, settings]);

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
    const under = thingUnder(map, ray.ray, settings.wallHeight, taken);
    wanted.current = under && under.distance < hit.distanceTo(ray.ray.origin) + 0.2 ? under.thing : null;
    const goal = wanted.current?.goal ?? { x: hit.x, z: hit.z };
    // (an unreachable spot: as near as it gets, then freeTick says so)
    route.current = findPath(walk, pose.current, goal, DOORS);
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
        takenItems={taken}
      />
      {message && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
          <p
            role="status"
            className="min-w-72 max-w-xl whitespace-pre-line px-14 py-9 text-center text-lg font-semibold drop-shadow-lg"
            style={{ backgroundImage: `url(${fantasyArt("s6-00")})`, backgroundSize: "100% 100%", color: "#3a2410" }}
          >
            {message.text}
          </p>
        </div>
      )}
    </div>
  );
}
