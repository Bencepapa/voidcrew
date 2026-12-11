import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import type { GameMode, GameModeProps } from "../../addons/gameMode";
import { playFootstep } from "../../audio/footstepPlayback";
import { footstepForCell } from "../../audio/footsteps";
import { fantasyArt } from "../../components/fantasy/fantasyArt";
import { useSharedSounds } from "../../editor/sharedSounds";
import { FREE_MOVE_SPEED, nearestDirection, poseCell, stepFreePose, type FreePose } from "../../game/freeMovement";
import { standingHeight } from "../../game/heights";
import { floorHeight } from "../../game/mapGeometry";
import { t } from "../../i18n";
import { isTextEntry } from "../../keyboardFocus";
import { textureTuning } from "../../render/textureTuning";
import type { ExternalView, PickedTarget, ViewPicking } from "../../render/viewport/externalView";
import { createAdventureCamera } from "./adventureCamera";
import { createFigureEditor, type FigureState } from "./editorFigure";
import { AdventurePlayHud } from "./AdventurePlayHud";
import { resumeAdventurePose, spawnAdventurePose } from "./adventurePose";
import { bearingOf } from "./followCamera";
import { heardByCamera } from "./heardByCamera";
import { findPath, type Path } from "./navigation";
import { doorAhead, standOff, targetReached } from "./targets";
import { createPlayerSprite } from "./playerSprite";
import { nearestThing, thingUnder, walkMap, withinReach, type Thing } from "./props";

const STRIDE = 0.55;
const HALL_REACH = 20;

function AdventureMode({
  active, blocked, map, loadRevision, arrivalPose, settings, openDoors, openingDoor, takenItems,
  syncPose, pickUpItem, use, openDoor, storyText, setEditor, children,
}: GameModeProps) {
  const walk = useMemo(() => walkMap(map), [map]);
  const doors = useMemo(() => ({
    isOpen: ({ x, y }: { x: number; y: number }) =>
      openDoors.has(`${x},${y}`) && !(openingDoor?.x === x && openingDoor.y === y),
  }), [openDoors, openingDoor]);
  const pose = useRef<FreePose | null>(null);
  const route = useRef<{ path: Path; thing: Thing | null; target: PickedTarget | null } | null>(null);
  const picking = useRef<ViewPicking | null>(null);
  // a target is worked once the pose it is worked from has rendered (Use reads where the party stands and faces)
  const later = useRef(0);
  useEffect(() => () => window.clearTimeout(later.current), []);
  const moved = useRef(0);
  const stride = useRef(STRIDE / 2);
  const camera = useRef<THREE.PerspectiveCamera | null>(null);
  const sounds = useSharedSounds();
  const { wallHeight } = settings;

  const [message, setNote] = useState<{ text: string; seconds: number } | null>(null);
  const setMessage = useCallback((text: string, seconds?: number) => {
    setNote(text ? { text, seconds: seconds ?? Math.max(3, text.length / 12) } : null);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setNote(null), message.seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (active && storyText) setMessage(storyText.text);
  }, [active, storyText, setMessage]);

  const lastSync = useRef("");
  const sync = useCallback((at: FreePose) => {
    const cell = poseCell(at);
    const facing = nearestDirection(at.yaw);
    const height = standingHeight(map, cell, at.y);
    const key = `${cell.x},${cell.y},${facing},${height}`;
    if (key === lastSync.current) return;
    lastSync.current = key;
    syncPose(cell, facing, height);
  }, [map, syncPose]);
  const positionMap = useRef<{ id: string; revision: number } | null>(null);
  const currentDoors = useRef(doors);
  currentDoors.current = doors;
  const arrival = useRef(arrivalPose);
  arrival.current = arrivalPose;
  useLayoutEffect(() => {
    route.current = null;
    window.clearTimeout(later.current);
    moved.current = 0;
    stride.current = STRIDE / 2;
    lastSync.current = "";
    setNote(null);
    // (kept while editing too: the editor draws the figure)
    const sameMap = positionMap.current?.id === map.id && positionMap.current.revision === loadRevision;
    const at = sameMap && pose.current
      ? resumeAdventurePose(walk, pose.current, currentDoors.current)
      : arrival.current
        ? resumeAdventurePose(walk, arrival.current, currentDoors.current)
        : spawnAdventurePose(walk, currentDoors.current);
    positionMap.current = { id: map.id, revision: loadRevision };
    pose.current = at;
    if (active) sync(at);
  }, [active, loadRevision, map.id, walk, sync]);

  const figure = useRef<Omit<FigureState, "pose">>(null!);
  figure.current = { map: walk, doors, wallHeight };
  const editor = useMemo(() => createFigureEditor(
    () => (pose.current ? { ...figure.current, pose: pose.current } : null),
    (next) => { pose.current = next; },
  ), []);
  useEffect(() => {
    if (active) return;
    setEditor(editor);
    return () => setEditor(null);
  }, [active, editor, setEditor]);

  const act = useCallback((thing: Thing) => {
    if (thing.item === undefined || pickUpItem(thing.item)) setMessage(thing.text, thing.seconds);
  }, [pickUpItem, setMessage]);
  const work = useRef({ use, openDoor });
  work.current = { use, openDoor };
  const workTarget = useCallback((target: PickedTarget) => {
    window.clearTimeout(later.current);
    later.current = window.setTimeout(() => {
      if (target.door) work.current.openDoor(target.door);
      else target.run?.();
    }, 50);
  }, []);
  const tick = (dt: number) => {
    const pending = route.current;
    let at = pose.current!;
    if (blocked || !pending || dt <= 0) return at;
    const { path, thing, target } = pending;
    let left = FREE_MOVE_SPEED * dt;
    while (left > 1e-6 && path.points.length) {
      const waypoint = path.points[0];
      const gap = Math.hypot(waypoint.x - at.x, waypoint.z - at.z);
      if (gap < 0.02) {
        path.points.shift();
        continue;
      }
      const step = Math.min(left, gap);
      const heading = { ...at, yaw: bearingOf(at, waypoint) };
      const next = stepFreePose(heading, { moveX: 0, moveY: step / (FREE_MOVE_SPEED * dt), turn: 0 }, dt, walk, doors).pose;
      const went = Math.hypot(next.x - at.x, next.z - at.z);
      at = next;
      moved.current += went;
      stride.current += went;
      if (stride.current >= STRIDE) {
        stride.current -= STRIDE;
        const under = poseCell(at);
        const sound = footstepForCell({ sounds, world: map.world, map, cell: under, tuningFor: textureTuning }).id;
        const heard = camera.current ? heardByCamera(camera.current, { x: at.x, y: at.y * wallHeight, z: at.z }) : undefined;
        if (sound) playFootstep(sound, map, under.x, under.y, undefined, undefined, heard);
      }
      left -= step;
      if (went < step * 0.2) {
        path.points.length = 0;
        path.reached = false;
      }
    }
    if (!path.points.length) {
      route.current = null;
      stride.current = STRIDE / 2;
      if (target && targetReached(target, at.x, at.z)) {
        at = { ...at, yaw: bearingOf(at, target.point) };
        workTarget(target);
      } else if (target) setMessage(t("app.modeUnreachable"));
      else if (thing && withinReach(thing, at.x, at.z)) {
        at = { ...at, yaw: bearingOf(at, thing.goal) };
        act(thing);
      } else if (thing || !path.reached) setMessage(t("app.modeUnreachable"));
    }
    pose.current = at;
    sync(at);
    return at;
  };

  useEffect(() => {
    if (!active || blocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || e.defaultPrevented || isTextEntry(e.target)) return;
      const at = pose.current;
      if (!at) return;
      e.preventDefault();
      const thing = nearestThing(map, at.x, at.z, wallHeight, takenItems);
      if (thing) return act(thing);
      const talk = picking.current?.talkNear(at.x, at.z);
      if (talk) return workTarget(talk);
      const door = doorAhead(map, at, openDoors);
      if (door) openDoor(door);
      else use();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, blocked, map, wallHeight, takenItems, openDoors, act, workTarget, openDoor, use]);

  const externalView = useMemo<ExternalView>(() => {
    let sprite: ReturnType<typeof createPlayerSprite> | undefined;
    let target: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | undefined;
    let applyCamera: ReturnType<typeof createAdventureCamera>;
    return {
      attach(scene, light, views) {
        picking.current = views;
        // (fresh each time play starts: the figure may have been moved to another camera's ground)
        applyCamera = createAdventureCamera(map);
        sprite = createPlayerSprite("mage1", light, true);
        target = new THREE.Mesh(
          new THREE.RingGeometry(0.1, 0.14, 24).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: "#ffe2a0", transparent: true, opacity: 0.7, depthWrite: false }),
        );
        target.visible = false;
        scene.add(sprite.mesh, target);
        return () => {
          sprite?.dispose();
          target?.removeFromParent();
          target?.geometry.dispose();
          target?.material.dispose();
          sprite = target = undefined;
          camera.current = null;
          picking.current = null;
        };
      },
      apply(cam, dt, height) {
        camera.current = cam;
        const at = pose.current!;
        const ears = applyCamera(cam, dt, height, at);
        sprite?.update(at.x, at.y, at.z, at.yaw, cam, moved.current, height);
        moved.current = 0;
        const end = route.current?.path.points.at(-1);
        if (target) {
          target.visible = !!end;
          if (end) target.position.set(end.x, floorHeight(map, Math.round(end.x), Math.round(end.z)) * height + 0.01, end.z);
        }
        return ears;
      },
    };
  }, [map]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const cam = camera.current;
    const at = pose.current;
    if (!cam || !at || blocked || event.button !== 0 || !(event.target instanceof HTMLCanvasElement)) return;
    const box = event.target.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(ndc, cam);
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -at.y * wallHeight);
    const hit = ray.ray.intersectPlane(floor, new THREE.Vector3());
    if (!hit) return;
    setMessage("");
    window.clearTimeout(later.current);
    const under = thingUnder(map, ray.ray, wallHeight, takenItems);
    const picked = picking.current?.at(ndc) ?? null;
    // (a loose item lying before what is picked wins)
    const target = under?.thing.item === undefined ? picked : null;
    const thing = !target && under && under.distance < hit.distanceTo(ray.ray.origin) + 0.2 ? under.thing : null;
    const goal = target ? standOff(target.point, at) : thing?.goal ?? hit;
    route.current = { path: findPath(walk, at, goal, doors), thing, target };
  };

  const overlay = message && (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
      <p
        role="status"
        className="min-w-72 max-w-xl whitespace-pre-line px-14 py-9 text-center text-lg font-semibold drop-shadow-lg"
        style={{ backgroundImage: `url(${fantasyArt("s6-00")})`, backgroundSize: "100% 100%", color: "#3a2410" }}
      >
        {message.text}
      </p>
    </div>
  );
  return children(active ? { tick, externalView, onPointerDown, overlay } : undefined);
}

export const gameMode = {
  Component: AdventureMode,
  PlayHud: AdventurePlayHud,
  viewSettings: (settings) => ({
    ...settings, fisheye: 0, bobEnabled: false, viewDistance: HALL_REACH, viewDistanceCap: HALL_REACH, brightness: settings.brightness * 1.8,
  }),
} satisfies GameMode;
