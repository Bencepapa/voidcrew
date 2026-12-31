import { applyViewShift } from "./viewShift";
import { restView } from "./restView";
import { isScenePreviewStaged, stageSun } from "../../game/story/sceneStage";
import { copyScenePreviewFrame } from "./scenePreviewFrame";
import { renderingHeld } from "../renderPause";
import { ACCENT_UNIFORMS } from "../accent";
import { editorFrameRendered, editorFrameStarted, isMeasuringEditorFrame, timeEditorDraw } from "../../editor/editPerformance";
import { timeRoomCapturePresentation } from "./roomCaptureTiming";
import { profBegin, profEnd, profFrameEnd, profFrameStart } from "./frameProfiler";
import { createStaticMatrixSync } from "./staticSceneMatrices";
import { actorHeight } from "../../game/actors";
import {
  AIM_CAMERA_TAU, AIM_FRAMING, AIM_MIN_FOV, type CamTarget, DOWN_EYE, DOWN_FALL_MS, DOWN_LOOK_UP, DOWN_ROLL,
  LIFT_DIP_MS, PEEK_IDLE_MS, PEEK_RETURN_TAU, SHAFT_LIGHT_INTENSITY, SHAFT_LIGHT_PERIOD_MS, SHAFT_LIGHT_SWEEP,
  STAIRS_RISE, STAIRS_WALK, TOPDOWN_FOV, TOPDOWN_REACH, TRANSIT_FADE_IN_S, verticalFov, zoomedFov,
} from "./camera";
import { lensK } from "../lens";
import { cellAt, liftDoorOf } from "../../game/map";
import { climbPose, easeOutQuad, FALL_GRAVITY, FALL_START, jumpPose, lerp, smoothstep } from "./poses";
import { DIR_VECTOR } from "../../game/movement";
import { DOOR_OPEN_MS, NO_LAYERS, SURFACE_GLOW } from "./constants";
import { effectiveViewDistance } from "../graphics";
import { FIRE_LIGHT_INTENSITY, FIRE_LIGHT_LIFT } from "./lighting";
import { fogRange } from "./fog";
import { forwardOf } from "../../game/freeMovement";
import { gameClock } from "../../game/clock";
import { tickLightSource, activeLightNow } from "../../game/lightSourceStore";
import { lightOutput } from "../../game/lightSource";
import { gameSound } from "../../audio/gameSound";
import { kitMaterials } from "./walls";
import { MAX_STEP } from "../../game/heights";
import { textureTuning } from "../textureTuning";
import * as THREE from "three";
import type { SmokeBody } from "../smoke";
import type { AccentUniforms } from "../accent";
import type { GameMap, Vec2 } from "../../game/types";
import type { DecalLibrary } from "../decals";
import type { ViewportSettings } from "./settings";
import { skyTint } from "./sky";
import { duskLook, duskSkyTint } from "./duskLook";
import { mapHorizon } from "../../game/renderLook";
import type { WallKit } from "./walls";
import type { TopdownState } from "./sightView";
import type { ReliefStats, AimFrame, AimFocus, ViewportStats } from "./contracts";

import type { RefObject } from "react";
import type { PeekState } from "../../components/useViewControls";
import type { ActorState } from "../../game/actors";
import type { Weapon } from "../../game/combat";
import type { DoorType } from "../../game/doorTypes";
import type { DoorAnimation } from "./doorAnimation";
import type { FreePose } from "../../game/freeMovement";
import type { LiftRide, MapTransit } from "../../game/useGameState";
import type { LightGridUniforms } from "../lightGrid";

interface FrameLoopDeps {
  getLiveMap: () => GameMap;
  getSightCells: () => Set<string>;
  getVisibleProps: () => ReadonlyMap<number, THREE.Object3D>;
  isDisposed: () => boolean;
  isReady: () => boolean;
  hasPendingSceneWork: () => boolean;
  actorMeshes: ReturnType<typeof import("./actorRendering").createActorRendering>["actorMeshes"];
  actorsRef: RefObject<readonly ActorState[]>;
  aimFocusRef: RefObject<AimFocus | null>;
  aimFrameRef: RefObject<AimFrame | null>;
  aimingRef: RefObject<Weapon | null>;
  allKits: () => WallKit[];
  ambient: THREE.AmbientLight;
  animRef: RefObject<{ from: CamTarget; to: CamTarget; start: number; climb?: boolean; jumpSide?: Vec2; } | null>;
  applyMaterialViews: (s: ViewportSettings) => void;
  backingMat: THREE.MeshBasicMaterial;
  bakeRuntime: Pick<ReturnType<typeof import("./bakeRuntime").createBakeRuntime>, "hasPendingBake" | "updateProbeDebug">;
  billboardView: ReturnType<typeof import("./propBillboard").createPropBillboardView>;
  vegetationImpostors?: Pick<ReturnType<typeof import("./vegetationImpostors").createVegetationImpostors>, "update">;
  camera: THREE.PerspectiveCamera;
  cavity: { value: number };
  ceilingY: (x: number, y: number) => number;
  cullFacing: () => void;
  syncPropShadows: () => void;
  decals: DecalLibrary;
  doorAnimsRef: RefObject<Map<string, DoorAnimation>>;
  playDoorMotion: (cell: { x: number; y: number }, open: boolean, duration: number) => void;
  doorPreview: DoorType | undefined;
  downAtRef: RefObject<number | null>;
  editModeRef: RefObject<boolean>;
  editorMarkers: Pick<ReturnType<typeof import("./editorMarkers").createEditorMarkers>, "updateSoundMarkers" | "updateLinkPlates" | "updateWaypoints">;
  facingSurfaces: THREE.Object3D[];
  fadeLevelRef: RefObject<number>;
  fadeRef: RefObject<HTMLDivElement | null>;
  fences: Pick<ReturnType<typeof import("./fenceMarkers").createFenceMarkers>, "syncFenceMarkers">;
  floorY: (x: number, y: number) => number;
  plateOffsetAt: (x: number, z: number, floor: number) => number;
  fog: THREE.Fog;
  fogBackground: THREE.Color;
  setHorizon: (active: boolean, map: GameMap, showBand: boolean) => void;
  externalViewRef: RefObject<import("./externalView").ExternalView | undefined>;
  freeTickRef: RefObject<((dt: number) => FreePose) | undefined>;
  hiddenLayersRef: RefObject<ReadonlySet<string>>;
  itemsLoot: Pick<ReturnType<typeof import("./itemsLoot").createItemsLoot>, "hideItems">;
  latestMapRef: RefObject<GameMap>;
  layFlatSprites: () => void;
  lightFixtures: Pick<ReturnType<typeof import("./lightFixtures").createLightFixtures>, "updateVisibility">;
  lightGrid: LightGridUniforms;
  liveRef: RefObject<CamTarget>;
  map: GameMap;
  mapLightState: Pick<ReturnType<typeof import("./lightFixtures").createMapLightState>, "mapLights">;
  newMap: boolean;
  onStatsRef: RefObject<((stats: ViewportStats) => void) | undefined>;
  ownAccents: { hue: number; range: number; uniforms: AccentUniforms; }[];
  ownMaterials: THREE.MeshStandardMaterial[];
  peekRefRef: RefObject<RefObject<PeekState> | undefined>;
  pointLight: THREE.PointLight;
  postPipeline: Pick<ReturnType<typeof import("./postPipeline").createPostPipeline>, "renderGeometryView">;
  propInstances?: ReturnType<typeof import("./propInstances").createPropInstances>;
  markedProps: ReadonlySet<number>;
  applySceneStage(base: import("./sceneStageView").StageBase): void;
  getPlacementRevision: () => number;
  propObjects: Map<number, THREE.Object3D>;
  getReliefStats: () => ReliefStats | null;
  reflectionTest?: ReturnType<typeof import("./reflectionTestSphere").addReflectionTestSphere>;
  puddles: Pick<ReturnType<typeof import("./puddleProps").createPuddleProps>, "update" | "showCubeAt" | "invalidateDoor" | "frameStats">;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  rideRef: RefObject<LiftRide | null | undefined>;
  selectionBox: Pick<ReturnType<typeof import("./selectionBox").createSelectionBox>, "updateEditHighlight">;
  settings: ViewportSettings;
  settingsRef: RefObject<ViewportSettings>;
  setTopdown: (on: boolean) => void;
  shaftLight: THREE.PointLight;
  shipAccentRef: RefObject<number | null>;
  smokeBodies: SmokeBody[];
  updateVenting?: (dt: number, x: number, z: number) => void;
  smokeFire: Pick<ReturnType<typeof import("./smokeFire").createSmokeFire>, "fireEmitters" | "updateParticles" | "updateMarkers" | "setVisible">;
  actorEffects: Pick<ReturnType<typeof import("./actorEffects").createActorEffects>, "update" | "updateParticles">;
  topdown: TopdownState;
  topdownControls: { keys: Set<string>; dispose: () => void };
  transitRef: RefObject<MapTransit | null>;
  updateActors: (camX: number, camZ: number) => void;
  updateAimFrame: (weapon: Weapon, camX: number, camZ: number, aimZoom: number) => void;
  updateEventMarkers: () => void;
  updateLightPool: (party: { x: number; z: number; }, cam: { x: number; y: number; z: number; fwdX: number; fwdZ: number; }, intensityScale: number, dt: number) => void;
  updateLockMarkers: () => void;
  updateLoot: (camX: number, camZ: number, feetY: number, faceX?: number, faceZ?: number) => void;
  updatePartyCover: (camX: number, floorY: number, camZ: number, eye: number) => void;
  updateTracers: () => void;
  wallHeight: number;
}

export function createFrameLoop(deps: FrameLoopDeps) {
  const { getLiveMap, getSightCells, getVisibleProps, isDisposed, isReady, hasPendingSceneWork, actorMeshes, actorsRef,
    aimFocusRef, aimFrameRef, aimingRef, allKits, ambient, animRef, applyMaterialViews, backingMat,
    bakeRuntime, billboardView, vegetationImpostors, camera, cavity, ceilingY, cullFacing, syncPropShadows, decals, doorAnimsRef, doorPreview, playDoorMotion,
    downAtRef, editModeRef, editorMarkers, facingSurfaces, fadeLevelRef, fadeRef, fences, floorY, fog,
    fogBackground, setHorizon, externalViewRef, freeTickRef, hiddenLayersRef, itemsLoot, latestMapRef, layFlatSprites, lightFixtures,
    lightGrid, liveRef, map, mapLightState, newMap, onStatsRef, ownAccents, ownMaterials, peekRefRef,
    pointLight, postPipeline, propObjects, propInstances, markedProps, applySceneStage, getPlacementRevision, getReliefStats, reflectionTest, puddles, renderer, rideRef, scene, selectionBox, settings, settingsRef,
    setTopdown, shaftLight, shipAccentRef, smokeBodies, smokeFire, actorEffects, topdown, topdownControls, transitRef,
    updateActors, updateAimFrame, updateEventMarkers, updateLightPool, updateLockMarkers, updateLoot,
    updatePartyCover, updateTracers, wallHeight } = deps;
  let raf = 0;
  let fogColorNow = settings.fogColor;
  let pointLightColorNow = settings.headlampColor;
  let pointLightRangeNow = 8;
  let lanternSway = 0;
  let lastCamX: number | null = null;
  let lastCamZ: number | null = null;
  const inspectMaterialDefaults = new WeakMap<THREE.Material, { transparent: boolean; opacity: number; depthWrite: boolean }>();
  const reflectedDoorAnimations = new WeakSet<object>();
  const startedAt = performance.now();
  let lastFrameAt = startedAt;
  let lastStatsAt = 0;
  // frames counted for the fps
  let fpsFrames = 0;
  let fpsSince = performance.now();

  // aiming camera (see renderFrame): how far it's turned to the target
  // (0..1), where it looks, and its field of view there
  let aimBlend = 0;
  const aimLookAt = new THREE.Vector3();
  let aimFov = verticalFov(settings.fov, camera.aspect);
  let aimFovGoal = aimFov;
  let aimZoom = 1;

  let waterLightsAt = -1e9;
  // (whether a layer was hidden last frame: showing it again needs one pass)
  let hiddenApplied = false;
  let instancePlacementRevision = -1;
  let instanceMarkedCount = -1;
  let wasPreviewStaged = false;
  const syncStaticMatrices = createStaticMatrixSync(scene, propObjects);
  function renderFrame(warmup = false) {
    profBegin("staticMatrices");
    syncStaticMatrices();
    profEnd("staticMatrices");
    profBegin("frameSetup");
    const previewStaged = isScenePreviewStaged();
    const overhead = topdown.on && !previewStaged;
    editorFrameStarted();
    profEnd("frameSetup");
    profBegin("lightProbes");
    bakeRuntime.updateProbeDebug();
    profEnd("lightProbes");
    profBegin("actorsAndEditor");
    updateEventMarkers();
    updateLockMarkers();
    profEnd("actorsAndEditor");
    let s = settingsRef.current;
    const now = performance.now();
    const t = (now - startedAt) / 1000;
    // standing water: its ripples' clock, and the few lights nearest the eye
    // it glints with (the map's, and the fires')
    profBegin("waterLights");
    decals.waterUniforms.uTime.value = t;
    if (now - waterLightsAt > 250) {
      waterLightsAt = now;
      const eye = camera.position;
      const lights = [
        ...mapLightState.mapLights
          .filter((l) => !l.spot)
          .map((l) => ({ x: l.x, y: l.y * wallHeight, z: l.z, color: l.color, intensity: l.intensity })),
        ...[...smokeFire.fireEmitters.values()].filter(e => e.lightIntensity > 0).map(e => ({
          x: e.x, y: e.y + FIRE_LIGHT_LIFT * wallHeight, z: e.z, color: e.lightColor,
          intensity: FIRE_LIGHT_INTENSITY * e.lightIntensity * 0.5,
        })),
      ];
      lights.sort((a, b) => (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 - ((b.x - eye.x) ** 2 + (b.z - eye.z) ** 2));
      decals.setWaterLights(lights);
    }
    profEnd("waterLights");
    profBegin("camera");
    // capped so a stall (tab switch, breakpoint) doesn't teleport the
    // free-moving player through a wall
    const dt = Math.min(0.05, (now - lastFrameAt) / 1000);
    lastFrameAt = now;
    // the world's own time (bullet time slows it - see clock.ts): what
    // moves in it - its doors, smoke, flickering lights, flashes, loot -
    // goes by this; the party's own moves and looking round by real time
    const gameNow = gameClock.now();
    const gameDt = dt * gameClock.rate();
    if (!warmup && !doorPreview) tickLightSource(!editModeRef.current && s.headlamp);

    const anim = animRef.current;
    const freeTick = warmup ? undefined : freeTickRef.current;
    let cam: CamTarget;
    // free movement puts the eye right at the pose; grid movement pulls it
    // back from the cell center
    let pullback = s.cameraPullback;
    if (freeTick) {
      profBegin("freeMovement");
      const pose = freeTick(dt);
      profEnd("freeMovement");
      const f = forwardOf(pose.yaw);
      cam = { x: pose.x, z: pose.z, tx: pose.x + f.x, tz: pose.z + f.z, y: pose.y };
      animRef.current = null;
      pullback = 0;
    } else if (anim?.jumpSide) {
      const { cam: jumpCam, done } = jumpPose(anim.from, anim.to, anim.jumpSide, now - anim.start, s.moveDurationMs);
      cam = jumpCam;
      if (done) animRef.current = null;
    } else if (anim?.climb) {
      const { cam: climbCam, done } = climbPose(anim.from, anim.to, now - anim.start, s.moveDurationMs);
      cam = climbCam;
      if (done) animRef.current = null;
    } else if (anim) {
      const elapsed = now - anim.start;
      const p = s.moveDurationMs === 0 ? 1 : Math.min(1, elapsed / s.moveDurationMs);
      const e = easeOutQuad(p);
      // stepping off a ledge: walk out over the edge, then fall -
      // accelerating, so the landing reads as a drop rather than a slide
      const drop = anim.from.y - anim.to.y;
      let y = lerp(anim.from.y, anim.to.y, e);
      let done = p >= 1;
      if (drop > MAX_STEP + 1e-6) {
        const fallMs = 1000 * Math.sqrt((2 * drop) / FALL_GRAVITY);
        const f = Math.min(1, Math.max(0, (elapsed - s.moveDurationMs * FALL_START) / fallMs));
        y = anim.from.y - drop * f * f;
        done = done && f >= 1;
      }
      cam = {
        x: lerp(anim.from.x, anim.to.x, e),
        z: lerp(anim.from.z, anim.to.z, e),
        tx: lerp(anim.from.tx, anim.to.tx, e),
        tz: lerp(anim.from.tz, anim.to.tz, e),
        y,
      };
      if (done) animRef.current = null;
    } else {
      cam = liveRef.current;
    }
    liveRef.current = cam;

    // Stairs taken (see MapTransit): the eye walks on ahead and climbs or sinks
    // a floor's worth, turning half round on a spiral - while the sheet fades
    // to black. (Laid over the pose after it is kept, so arriving starts clean.)
    let stairsYaw = 0;
    const stairsRide = transitRef.current?.kind === "stairs" ? transitRef.current : null;
    if (stairsRide && now - stairsRide.start < stairsRide.duration) {
      const e = smoothstep(0, 1, (now - stairsRide.start) / stairsRide.duration);
      const len = Math.hypot(cam.tx - cam.x, cam.tz - cam.z) || 1;
      const walk = (STAIRS_WALK * e) / len;
      const dy = (stairsRide.up ? 1 : -1) * STAIRS_RISE * e;
      cam = { x: cam.x + (cam.tx - cam.x) * walk, z: cam.z + (cam.tz - cam.z) * walk, tx: cam.tx + (cam.tx - cam.x) * walk, tz: cam.tz + (cam.tz - cam.z) * walk, y: cam.y + dy };
      if (stairsRide.spiral) stairsYaw = (stairsRide.up ? 1 : -1) * Math.PI * e;
    }

    profBegin("doorAnimation");
    for (const [key, anim] of doorAnimsRef.current) {
      if (!reflectedDoorAnimations.has(anim)) {
        reflectedDoorAnimations.add(anim);
        const cell = anim.leaves[0].panel.parent?.userData.doorCell;
        if (cell) {
          puddles.invalidateDoor(cell.x, cell.y);
          if (!doorPreview && !editModeRef.current) {
            profBegin("audio");
            playDoorMotion(cell, anim.leaves[0].panel.userData.open, DOOR_OPEN_MS);
            profEnd("audio");
          }
        }
      }
      const p = Math.min(1, (gameNow - anim.start) / DOOR_OPEN_MS);
      const eased = easeOutQuad(p);
      for (const { panel, from, fromYaw, fromScale } of anim.leaves) {
        const target = panel.userData.open ? panel.userData.openPos : panel.userData.closedPos;
        panel.position.lerpVectors(from, target, eased);
        panel.rotation.y = lerp(fromYaw, panel.userData.open ? panel.userData.openYaw : 0, eased);
        panel.scale.x = lerp(fromScale, panel.userData.open ? panel.userData.openScale : 1, eased);
      }
      if (p >= 1) {
        doorAnimsRef.current.delete(key);
      }
    }
    profEnd("doorAnimation");

    // A lift ride: the cabin shakes (easing in and out), its lights dip
    // while the next deck is swapped in, and shaft lights sweep past
    // outside the door - downward while riding up, upward riding down.
    const ride = rideRef.current;
    let shake = 0;
    let rideDip = 1;
    let rideElapsed = 0;
    if (ride) {
      rideElapsed = now - ride.start;
      const p = rideElapsed / ride.duration;
      shake = smoothstep(0, 0.1, p) * (1 - smoothstep(0.85, 1, p));
      rideDip = 1 - 0.85 * (1 - smoothstep(0, LIFT_DIP_MS, Math.abs(rideElapsed - ride.swapAt)));
    }
    // A change of map (a gate): the view fades to black, stays black while the
    // next map loads (the loading screen covers it by then), and clears once
    // the party has arrived
    const transitNow = transitRef.current;
    if (transitNow) fadeLevelRef.current = smoothstep(transitNow.fadeFrom, 1, (now - transitNow.start) / transitNow.duration);
    else if (fadeLevelRef.current > 0) fadeLevelRef.current = Math.max(0, fadeLevelRef.current - dt / TRANSIT_FADE_IN_S);
    const resting = restView(now);
    if (fadeRef.current) fadeRef.current.style.opacity = String(Math.max(fadeLevelRef.current, resting.black));
    const shakeY = shake * (Math.sin(t * 37) * 0.006 + Math.sin(t * 23.3) * 0.004);
    // steady while editing: the bob sways the view enough to move what's
    // under the pointer between the floor and the ceiling - and with it
    // the surface (and the palette) a click would work on
    const bob = s.bobEnabled && !editModeRef.current ? s.playerBob : 0;
    const bobY = bob * Math.sin((t * 2 * Math.PI) / 3.2) * 0.035 + shakeY;
    const bobRoll = bob * Math.cos((t * 2 * Math.PI) / 1.6) * 0.015 + shake * Math.sin(t * 29) * 0.004;

    const fwdX = cam.tx - cam.x;
    const fwdZ = cam.tz - cam.z;
    const fwdLen = Math.hypot(fwdX, fwdZ) || 1;
    const moving = lastCamX !== null && lastCamZ !== null && Math.hypot(cam.x - lastCamX, cam.z - lastCamZ) > 0.0005;
    lastCamX = cam.x;
    lastCamZ = cam.z;
    // (the swing builds up quickly on the way and dies away slowly once the party stands)
    lanternSway += ((moving ? 1 : 0) - lanternSway) * Math.min(1, dt * (moving ? 4 : 0.9));

    // the normal field of view (the aiming camera narrows it, below)
    const fov = verticalFov(s.fov, camera.aspect);

    // glance-around (grid movement only): ease back to center once idle,
    // then turn the head by the offset around the eye
    const peek = peekRefRef.current?.current;
    let peekYaw = 0;
    if (peek && !freeTick) {
      if (!peek.held && now - peek.lastInputAt > PEEK_IDLE_MS) {
        peek.offset *= Math.exp(-dt / PEEK_RETURN_TAU);
        if (Math.abs(peek.offset) < 1e-3) peek.offset = 0;
      }
      peekYaw = peek.offset;
    }
    peekYaw += stairsYaw;
    // rotating the facing clockwise (seen from above) by peekYaw
    const fx = fwdX / fwdLen;
    const fz = fwdZ / fwdLen;
    const cos = Math.cos(peekYaw);
    const sin = Math.sin(peekYaw);
    const lookX = fx * cos - fz * sin;
    const lookZ = fz * cos + fx * sin;
    // the eye pulled back from the cell center against where it looks -
    // peeking included, so a glance circles the center just as a turn
    // does, and a peek that becomes a turn doesn't move the eye
    const camX = cam.x - lookX * pullback;
    const camZ = cam.z - lookZ * pullback;

    // dev-only: the view's actual heading, for checking turn continuity
    if (import.meta.env.DEV && !doorPreview) Object.assign(window, { __voidcrewViewYaw: Math.atan2(lookX, -lookZ) });

    // the crew down: the eye falls to the floor (faster and faster, a
    // little bounce) and the head rolls onto its side, looking up a bit
    const downAtMs = downAtRef.current;
    const down = downAtMs === null ? 0 : Math.min(1, (now - downAtMs) / DOWN_FALL_MS);
    const fall = down < 0.8 ? (down / 0.8) ** 2 : 1 - Math.sin(((down - 0.8) / 0.2) * Math.PI) * 0.08;
    const floor = cam.y * wallHeight;
    const plateOffset = editModeRef.current || anim?.jumpSide || anim?.climb ? 0 : deps.plateOffsetAt(cam.x, cam.z, floor);
    const floorBase = floor + plateOffset;
    const standY = floorBase + s.eyeHeight + bobY * (1 - down);
    const eyeY = standY + (floorBase + DOWN_EYE - standY) * fall;
    camera.position.set(camX, resting.sink > 0 ? floorBase + (eyeY - floorBase) * (1 - resting.sink) : eyeY, camZ);

    // aiming: turn to the target and zoom - framing it while a part is
    // picked, at the weapon's zoom for the mini-game - easing in and out
    const focus = aimFocusRef.current;
    const aimWeapon = aimingRef.current;
    const focused = aimWeapon && focus?.target != null ? actorMeshes.get(focus.target) : undefined;
    if (focused && aimWeapon) {
      const actor = actorsRef.current.find((a) => a.id === focus!.target);
      aimLookAt.copy(focused.mesh.position);
      const dist = Math.max(0.3, aimLookAt.distanceTo(camera.position));
      const h = actor ? actorHeight(actor.type) * wallHeight : 0.8;
      const framing = THREE.MathUtils.radToDeg(2 * Math.atan((h * AIM_FRAMING) / 2 / dist));
      aimFovGoal =
        focus!.phase === "pick"
          ? Math.min(fov, Math.max(AIM_MIN_FOV, framing))
          : Math.max(AIM_MIN_FOV, zoomedFov(fov, aimWeapon.aimZoom ?? 1));
    }
    aimBlend += ((focused ? 1 : 0) - aimBlend) * (1 - Math.exp(-dt / AIM_CAMERA_TAU));
    aimFov += (aimFovGoal - aimFov) * (1 - Math.exp(-dt / AIM_CAMERA_TAU));
    if (!focused) aimFovGoal = fov;
    const plainFov = overhead ? TOPDOWN_FOV : fov + (aimFov - fov) * aimBlend;
    // the fisheye lens (first person, textured view): the camera takes in more, the lens fits it back (see lens.ts)
    const lens = !overhead && s.geometryView === "textured" ? lensK(s.fisheye) : 0;
    camera.userData.lens = lens;
    const viewFov = lens ? zoomedFov(plainFov, 1 / (1 + lens)) : plainFov;
    if (Math.abs(camera.fov - viewFov) > 1e-3) {
      camera.fov = viewFov;
      camera.updateProjectionMatrix();
    }
    // the fantasy screen's sliding panels: the picture shifted toward the free part (see viewShift.ts)
    applyViewShift(camera, renderer.domElement.clientWidth || 1, renderer.domElement.clientHeight || 1, dt);
    aimZoom = Math.tan(THREE.MathUtils.degToRad(fov) / 2) / Math.tan(THREE.MathUtils.degToRad(plainFov) / 2);
    // editing: the view looks up or down as dragged (the look target is a
    // unit ahead, so the lift is the pitch's tangent)
    if (peek && !editModeRef.current) peek.pitch = 0;
    const editPitchLift = peek && editModeRef.current ? Math.tan(peek.pitch) : 0;
    camera.lookAt(
      camX + lookX + (aimLookAt.x - camX - lookX) * aimBlend,
      eyeY + (aimLookAt.y - eyeY) * aimBlend + DOWN_LOOK_UP * fall + editPitchLift,
      camZ + lookZ + (aimLookAt.z - camZ - lookZ) * aimBlend,
    );
    camera.rotateZ(bobRoll * (1 - aimBlend) + DOWN_ROLL * fall);
    const outside = !previewStaged && (!overhead || externalViewRef.current?.keepsCamera) ? externalViewRef.current : undefined;
    const outsideEars = outside?.apply(camera, dt, wallHeight);
    const dusk = stageSun(now);
    if (dusk > 0) {
      skyTint.value.setRGB(...duskSkyTint(s, dusk));
      s = { ...s, ...duskLook(s, dusk) };
    } else skyTint.value.setRGB(1, 1, 1);
    if (!overhead || wasPreviewStaged) {
      profBegin("sceneStage");
      applySceneStage({ x: cam.x, z: cam.z, fx, fz, eye: cam.y * wallHeight + s.eyeHeight });
      profEnd("sceneStage");
    }
    wasPreviewStaged = previewStaged;
    if (overhead && !editModeRef.current) setTopdown(false);
    if (overhead) {
      // (it starts over the party)
      if (topdown.fresh) {
        topdown.fresh = false;
        topdown.x = cam.x;
        topdown.z = cam.z;
      }
      // the view's panning keys (WASD / arrows, the heading's frame; Shift: faster), Q / E turn it
      const move = topdownControls.keys;
      const speed = topdown.h * 0.9 * (move.has("Shift") ? 2.5 : 1) * dt;
      const sy = Math.sin(topdown.yaw);
      const cy = Math.cos(topdown.yaw);
      const forward = (move.has("w") || move.has("arrowup") ? 1 : 0) - (move.has("s") || move.has("arrowdown") ? 1 : 0);
      const right = (move.has("d") || move.has("arrowright") ? 1 : 0) - (move.has("a") || move.has("arrowleft") ? 1 : 0);
      topdown.x += (sy * forward + cy * right) * speed;
      topdown.z += (-cy * forward + sy * right) * speed;
      topdown.yaw += ((move.has("e") ? 1 : 0) - (move.has("q") ? 1 : 0)) * 1.4 * dt;
      const liveMap = getLiveMap();
      topdown.x = Math.min(liveMap.width, Math.max(-1, topdown.x));
      topdown.z = Math.min(liveMap.height, Math.max(-1, topdown.z));
      // the view looks at the floor under (x, z), from `h` above it, back along the heading
      const sinT = Math.sin(topdown.tilt);
      const dist = topdown.h / sinT;
      const fx = Math.sin(topdown.yaw);
      const fz = -Math.cos(topdown.yaw);
      const baseY = floorY(Math.round(topdown.x), Math.round(topdown.z));
      camera.up.set(fx, 0, fz);
      camera.position.set(topdown.x - fx * dist * Math.cos(topdown.tilt), baseY + topdown.h, topdown.z - fz * dist * Math.cos(topdown.tilt));
      camera.lookAt(topdown.x, baseY, topdown.z);
    } else if (camera.up.y !== 1) {
      camera.up.set(0, 1, 0);
    }
    if (overhead) billboardView.value.set(-Math.sin(topdown.yaw), Math.cos(topdown.yaw), 1);
    else billboardView.value.z = 0;
    profEnd("camera");
    if (vegetationImpostors) {
      profBegin("vegetationImpostors");
      vegetationImpostors.update(camera, overhead);
      profEnd("vegetationImpostors");
    }

    profBegin("materials");
    // (the player's brightness: every light of the scene scaled at once, see ViewportSettings.brightness)
    const bright = s.brightness;
    ambient.intensity = s.ambientIntensity * bright;
    backingMat.visible = s.wallBacking || s.backingInspect;
    backingMat.color.setHex(s.backingInspect ? 0xffffff : 0x000000);
    if (backingMat.fog === s.backingInspect) {
      backingMat.fog = !s.backingInspect;
      backingMat.needsUpdate = true;
    }
    const light = lightOutput({
      needsSource: !editModeRef.current && !!s.lightNeedsSource,
      headlamp: s.headlamp,
      ownGlow: !editModeRef.current && map.world === "fantasy",
      pointLightIntensity: s.pointLightIntensity,
      headlampColor: s.headlampColor,
      active: activeLightNow(),
      nowMs: now,
      moving,
      sway: lanternSway,
    });
    pointLight.intensity = light.intensity * rideDip * bright;
    if (light.color !== pointLightColorNow) {
      pointLightColorNow = light.color;
      pointLight.color.set(light.color);
    }
    if (light.range !== pointLightRangeNow) {
      pointLightRangeNow = light.range;
      pointLight.distance = light.range;
    }
    profBegin("lightGrid");
    lightGrid.scale.value = s.bakedLights ? s.mapLightIntensity * rideDip * bright : 0;
    const reflectionsEnabled = s.reflectionMode !== "off";
    lightGrid.reflectionStrength.value = reflectionsEnabled && s.probeReflections && lightGrid.reflectionReady ? s.probeReflectionStrength : 0;
    profEnd("lightGrid");
    const viewReach = overhead ? TOPDOWN_REACH : effectiveViewDistance(s);
    const fogSpan = fogRange(viewReach, s.fogStart, s.fogEnd);
    if (fog.far !== fogSpan.far || fog.near !== fogSpan.near) {
      fog.far = fogSpan.far;
      fog.near = fogSpan.near;
      camera.far = viewReach + 0.5;
      camera.updateProjectionMatrix();
    }
    if (s.fogColor !== fogColorNow) {
      fogColorNow = s.fogColor;
      fog.color.set(s.fogColor);
      fogBackground.set(s.fogColor);
    }
    const mapViewOn = s.geometryView === "normals" || s.geometryView === "depth";
    for (const kit of allKits()) {
      const tune = textureTuning(kit.id);
      for (const mat of kitMaterials(kit)) {
        const inspect = s.backingInspect && !kit.floor;
        if (!inspectMaterialDefaults.has(mat)) inspectMaterialDefaults.set(mat, { transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite });
        const original = inspectMaterialDefaults.get(mat)!;
        const transparent = inspect || original.transparent;
        if (mat.transparent !== transparent) {
          mat.transparent = transparent;
          mat.needsUpdate = true;
        }
        mat.opacity = inspect ? 0.25 : original.opacity;
        mat.depthWrite = inspect ? false : original.depthWrite;
        // (one with its own surface map keeps it; a set's own tuning
        // scales the viewer's values)
        if (!mat.userData.surface) {
          mat.roughness = Math.min(1, s.roughness * (tune?.rough ?? 1));
          mat.metalness = Math.min(1, s.metalness * (tune?.metal ?? 1));
        } else {
          mat.metalness = 1;
        }
        mat.aoMapIntensity = s.aoIntensity;
      }
      // (a floor's normal strength: its own, else 1 - the Asset Manager's baseline - not the walls' setting on top
      // of its tuned value)
      const strength = kit.floor ? (s.floorNormalStrength > 0 ? s.floorNormalStrength : 1) : s.normalStrength;
      const normal = strength * (kit.normal ?? 1) * (tune?.normal ?? 1);
      kit.wallMat.normalScale.set(normal, normal);
      kit.litMat?.normalScale.set(normal, normal);
      if (kit.wallMat.userData.glow && !mapViewOn) kit.wallMat.emissiveIntensity = SURFACE_GLOW;
    }
    decals.forEachLitMaterial((mat) => {
      // (a decal's own base - roughness 0.75, metalness 0.15 - at the viewer's defaults (0.55, 0.45), scaled with the
      // sliders: a plain metalness of 1 blacked them out, as the floors it lies on are only tuned a part of it)
      mat.roughness = Math.min(1, 0.75 * (s.roughness / 0.55));
      mat.metalness = Math.min(0.5, 0.15 * (s.metalness / 0.45));
      // (like a floor's: its own strength setting, else 1)
      const normal = (s.floorNormalStrength > 0 ? s.floorNormalStrength : 1) * (mat.userData.normalStrength ?? 1);
      mat.normalScale.set(normal, normal);
    });
    for (const mat of ownMaterials) {
      const tune = mat.userData.tuneId ? textureTuning(mat.userData.tuneId as string) : undefined;
      if (mat.userData.surface) {
        mat.metalness = 1;
      } else {
        mat.roughness = Math.min(1, s.roughness * (tune?.rough ?? 1));
        mat.metalness = Math.min(1, s.metalness * (tune?.metal ?? 1));
      }
      mat.aoMapIntensity = s.aoIntensity;
      const normal = s.normalStrength * (mat.userData.normal ?? 1) * (tune?.normal ?? 1);
      mat.normalScale.set(normal, normal);
    }
    cavity.value = s.aoDirect;
    // the deck's accent turned to the ship's livery (none: as painted)
    const deckAccent = latestMapRef.current.accent;
    const livery = s.shipAccent === "painted" ? null : s.shipAccent === "rolled" ? (shipAccentRef.current ?? null) : s.shipAccent;
    const turn = deckAccent && livery !== null ? (((livery - deckAccent.hue) % 360) + 360) % 360 : 0;
    ACCENT_UNIFORMS.uAccentShift.value = turn / 360;
    ACCENT_UNIFORMS.uAccentFrom.value = (deckAccent?.hue ?? 0) / 360;
    ACCENT_UNIFORMS.uAccentWidth.value = (deckAccent?.range ?? 30) / 360;
    ACCENT_UNIFORMS.uAccentMinSat.value = s.accentMinSat;
    // (a set with its own accent: from its own hue to the same livery)
    for (const own of ownAccents) {
      own.uniforms.uAccentShift.value = livery !== null ? (((livery - own.hue) % 360) + 360) % 360 / 360 : 0;
      own.uniforms.uAccentFrom.value = own.hue / 360;
      own.uniforms.uAccentWidth.value = own.range / 360;
      own.uniforms.uAccentMinSat.value = s.accentMinSat;
    }
    profEnd("materials");
    // the headlamp: just above the eyes, where they are - it used to circle
    // the camera (an early experiment), which read as a light wandering
    // about the walls; at the eye it also never slips behind a wall plane
    // (lighting the back of its front faces and only the step sides of
    // relief walls)
    const camCell = { x: Math.round(camX), y: Math.round(camZ) };
    const ceilingHere = cellAt(map, camCell.x, camCell.y) === "wall" ? eyeY + 0.5 : ceilingY(camCell.x, camCell.y);
    pointLight.position.set(
      camX + light.offset[0] - (fwdZ / fwdLen) * (light.side ?? 0),
      // above the eyes, but never through the ceiling
      Math.min(eyeY - bobY + 0.3, ceilingHere - 0.08) + light.offset[1],
      camZ + light.offset[2] + (fwdX / fwdLen) * (light.side ?? 0),
    );
    profBegin("actorsAndEditor");
    // (sprites turn to whoever looks: the outside camera, if there is one)
    const faceX = outside ? camera.position.x : camX;
    const faceZ = outside ? camera.position.z : camZ;
    const square = outside?.square?.() && outsideEars ? 1e5 : 0;
    updateActors(faceX - (outsideEars?.fx ?? 0) * square, faceZ - (outsideEars?.fz ?? 0) * square);
    actorEffects.update(actorsRef.current, actorMeshes, gameNow);
    updateLoot(camX, camZ, floorBase, faceX, faceZ);
    profEnd("actorsAndEditor");
    profBegin("particlesSmoke");
    deps.updateVenting?.(gameDt, camX, camZ);
    smokeFire.updateParticles(gameDt, t, s, getSightCells(), smokeBodies);
    actorEffects.updateParticles(gameDt, camera, getSightCells(), s.ambientIntensity, s.smokeStyle, s.particleEvery,
      !(editModeRef.current && hiddenLayersRef.current.has("smoke")));
    smokeFire.updateMarkers();
    profEnd("particlesSmoke");
    profBegin("actorsAndEditor");
    editorMarkers.updateSoundMarkers();
    editorMarkers.updateWaypoints();
    fences.syncFenceMarkers();
    editorMarkers.updateLinkPlates(gameNow);
    updateTracers();
    camera.updateMatrixWorld();
    selectionBox.updateEditHighlight();
    updatePartyCover(camX, floorBase, camZ, s.eyeHeight);
    if (aimWeapon) updateAimFrame(aimWeapon, camX, camZ, aimZoom);
    else if (aimFrameRef.current) aimFrameRef.current = null;
    profEnd("actorsAndEditor");
    // (the ears: where the party's eye is and which way it looks - see audio/soundSystem.ts)
    // (in the editor's top-down view it is the spot looked at: the camera floats high above the map)
    // (nothing is heard of a view that is held back: its one frame of warming up would start every loop of the map)
    if (!doorPreview && !renderingHeld()) {
      profBegin("audio");
      gameSound.frame(
        overhead
          ? { x: topdown.x, y: floorY(Math.round(topdown.x), Math.round(topdown.z)) + s.eyeHeight, z: topdown.z, fx: Math.sin(topdown.yaw), fz: -Math.cos(topdown.yaw) }
          : { x: camX, y: eyeY, z: camZ, ...(outsideEars ? { fx: outsideEars.fx, fz: outsideEars.fz } : { fx: fwdX / fwdLen, fz: fwdZ / fwdLen }) },
      );
      profEnd("audio");
    }
    profBegin("lightPool");
    updateLightPool(
      overhead ? { x: topdown.x, z: topdown.z } : { x: cam.x, z: cam.z },
      overhead
        ? { x: topdown.x, y: floorY(Math.round(topdown.x), Math.round(topdown.z)) + 1, z: topdown.z, fwdX: 0, fwdZ: 0 }
        : { x: camX, y: eyeY, z: camZ, fwdX: fwdX / fwdLen, fwdZ: fwdZ / fwdLen },
      s.mapLightIntensity * rideDip * bright * (editModeRef.current && hiddenLayersRef.current.has("light") ? 0 : 1),
      dt,
    );
    profEnd("lightPool");
    profBegin("sightVisibility");
    cullFacing();
    profEnd("sightVisibility");
    syncPropShadows();
    profBegin("sightVisibility");
    lightFixtures.updateVisibility(editModeRef.current, hiddenLayersRef.current.has("light"));
    profEnd("sightVisibility");

    profBegin("lightFixtures");
    const liftDoor = ride ? liftDoorOf(map, { x: Math.round(cam.x), y: Math.round(cam.z) }) : undefined;
    if (ride && liftDoor) {
      const v = DIR_VECTOR[liftDoor.facing];
      const phase = (rideElapsed / SHAFT_LIGHT_PERIOD_MS) % 1;
      const offset = (ride.up ? 1 - 2 * phase : 2 * phase - 1) * SHAFT_LIGHT_SWEEP;
      shaftLight.position.set(liftDoor.cell.x + v.x * 0.3, eyeY + offset, liftDoor.cell.y + v.y * 0.3);
      shaftLight.intensity = SHAFT_LIGHT_INTENSITY * shake * (1 - Math.abs(offset) / SHAFT_LIGHT_SWEEP) ** 2;
    } else {
      shaftLight.intensity = 0;
    }
    profEnd("lightFixtures");

    // the layers the editor hides (only while editing)
    profBegin("layerVisibility");
    const hidden = editModeRef.current ? hiddenLayersRef.current : NO_LAYERS;
    if (hidden.size || hiddenApplied) {
      // Surfaces already restore their visibility in the culling pass above.
      if (hidden.has("texture")) for (const obj of facingSurfaces) obj.visible = false;
      backingMat.visible = s.wallBacking && !hidden.has("texture");
      smokeFire.setVisible(!hidden.has("smoke"));
      decals.setVisible(!hidden.has("decal"));
      if (hidden.has("item")) itemsLoot.hideItems();
      if (hidden.has("robot")) {
        for (const entry of actorMeshes.values()) {
          entry.mesh.visible = false;
          entry.shadow.visible = false;
        }
      }
      hiddenApplied = hidden.size > 0;
    }
    profEnd("layerVisibility");
    profBegin("topdownSprites");
    layFlatSprites();
    profEnd("topdownSprites");
    profBegin("materials");
    applyMaterialViews(s);
    profEnd("materials");
    profBegin("reflections");
    const textured = s.geometryView === "textured";
    const currentMap = latestMapRef.current;
    setHorizon(textured && mapHorizon(currentMap) === "sky", currentMap, textured && !overhead);
    const canRenderReflections = isReady() && textured;
    const liveMap = getLiveMap();
    const restoreRoomMaterials = puddles.update(liveMap, renderer, pointLight, camera, now, t, canRenderReflections,
      facingSurfaces, propObjects, getVisibleProps(), textured && s.roomMaterialReflections, cam, s.showRoomReflectionCube, s, {
        editing: editModeRef.current,
        pendingWork: bakeRuntime.hasPendingBake() || hasPendingSceneWork(),
        previewBase: liveMap.structureKey !== map.structureKey ? map : undefined,
        sightCells: getSightCells(),
        placementRevision: getPlacementRevision(),
        materialKey: `${s.roughness}|${s.metalness}|${s.backingInspect}`,
      });
    const reflectionStats = puddles.frameStats();
    reflectionTest?.update(reflectionStats.roomCapture && s.reflectionTestCubemap,
      canRenderReflections, renderer, pointLight, facingSurfaces);
    if (reflectionStats.roomCapture && s.showRoomReflectionCube) puddles.showCubeAt(cam.x, cam.z);
    else puddles.showCubeAt();
    profEnd("reflections");
    profBegin("frameTiming");
    const finishDrawTiming = isMeasuringEditorFrame() ? timeEditorDraw(renderer.getContext()) : undefined;
    const finishRoomPresentation = timeRoomCapturePresentation();
    const programsBeforePresentation = finishRoomPresentation ? renderer.info.programs?.length ?? 0 : 0;
    profEnd("frameTiming");
    let instanceStats: ReturnType<NonNullable<typeof propInstances>["prepare"]> | undefined;
    try {
      if (propInstances && !editModeRef.current && textured && !s.backingInspect && !hasPendingSceneWork()) {
        profBegin("propInstances");
        const revision = getPlacementRevision();
        if (revision !== instancePlacementRevision || markedProps.size !== instanceMarkedCount) {
          propInstances.invalidate();
          instancePlacementRevision = revision;
          instanceMarkedCount = markedProps.size;
        }
        instanceStats = propInstances.prepare(camera, getVisibleProps().values());
        profEnd("propInstances");
      }
      profBegin("renderSetup");
      postPipeline.renderGeometryView(s.geometryView, s);
      profEnd("renderSetup");
      profBegin("scenePreviewCopy");
      copyScenePreviewFrame(renderer.domElement);
      profEnd("scenePreviewCopy");
    }
    finally {
      if (propInstances) {
        profBegin("propInstances");
        propInstances.restore();
        profEnd("propInstances");
      }
      profBegin("frameTiming");
      finishRoomPresentation?.({ programsAdded: (renderer.info.programs?.length ?? 0) - programsBeforePresentation });
      finishDrawTiming?.();
      profEnd("frameTiming");
      if (restoreRoomMaterials) {
        profBegin("reflections");
        restoreRoomMaterials();
        profEnd("reflections");
      }
    }
    profBegin("frameTiming");
    editorFrameRendered();
    profEnd("frameTiming");

    fpsFrames++;
    if (now - lastStatsAt > 500) {
      profBegin("statsCallback");
      lastStatsAt = now;
      const elapsed = now - fpsSince;
      const fps = elapsed > 0 ? (fpsFrames * 1000) / elapsed : 0;
      fpsFrames = 0;
      fpsSince = now;
      profBegin("reactCallbacks");
      onStatsRef.current?.({
        renderedTriangles: renderer.info.render.triangles,
        drawCalls: renderer.info.render.calls,
        instancedDrawCalls: instanceStats?.draws ?? 0,
        instancesDrawn: instanceStats?.instances ?? 0,
        visibleCells: getSightCells().size,
        reflection: { mapId: liveMap.id, ...reflectionStats },
        fps,
        frameMs: fps > 0 ? 1000 / fps : 0,
        relief: getReliefStats(),
      });
      profEnd("reactCallbacks");
      profEnd("statsCallback");
    }
  }

  function animate() {
    profFrameStart(renderer.info);
    try {
      if (isDisposed()) return;
      // The loading screen covers a new map completely. Let its assets
      // and worker results reach the main thread before drawing the scene.
      // (under a full-screen panel only its own door preview, a story scene preview, or a scene still getting
      // ready, needs frames)
      const hidden = renderingHeld() && !doorPreview && isReady() && !isScenePreviewStaged();
      if (!hidden && (!newMap || isReady())) renderFrame();
      raf = requestAnimationFrame(animate);
    } finally {
      profFrameEnd();
    }
  }

  function renderDebugFrame() {
    profFrameStart(renderer.info);
    try {
      renderFrame();
    } finally {
      profFrameEnd();
    }
  }
  return {
    renderFrame: renderDebugFrame, renderWarmupFrame: () => renderFrame(true),
    start: animate, dispose: () => cancelAnimationFrame(raf),
  };
}
