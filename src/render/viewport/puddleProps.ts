import { Group, Mesh, PlaneGeometry, PMREMGenerator, Vector3, type Material, type MeshPhysicalMaterial, type PerspectiveCamera, type PointLight, type Scene, type Texture, type WebGLRenderer, type WebGLRenderTarget, type WebGLCubeRenderTarget, type Object3D } from "three";
import { markEditorPerformance } from "../../editor/editPerformance";
import { PUDDLE_PROP, type PuddleRipple } from "../../game/puddle";
import type { GameMap } from "../../game/types";
import { useLightGrid, type LightGridUniforms } from "../lightGrid";
import { createPuddleMaterial } from "./puddleMaterial";
import { createIncrementalRoomCapture } from "./incrementalRoomCapture";
import { reflectionRooms, type ReflectionRoom } from "./reflectionRooms";
import { hasRoomMetal, roomMetalMeshes, supportsSurfaceSsr, syncRoomMetal, type RoomMetalMaterial } from "./roomMetal";
import { createRoomReflectionDebug } from "./roomReflectionDebug";
import { createRoomCaptureSchedule } from "./roomCaptureSchedule";
import { noteRoomCapturePublished } from "./roomCaptureTiming";
import { renderedSpecs } from "./sceneCache";
import { createPuddleSsr } from "./puddleSsr";
import { puddleSsrMode, surfaceSsrScope, type ReflectionMode } from "../reflectionMode";
import { surfaceSsrKind } from "./surfaceSsr";
import { precompileReflectionMaterials } from "./roomShaderPrecompile";

const PUDDLE_MESH = "reflectivePuddle";
const MAX_ROOMS = 4;
const ROOM_FACE_SIZE = 64;

type RoomCapture = { target: WebGLRenderTarget; cube?: WebGLCubeRenderTarget; metal: Map<Material, RoomMetalMaterial>; screenMetal: Map<Material, RoomMetalMaterial>; revision: number; local: boolean };
type CaptureState = { editing: boolean; pendingWork: boolean; surfaceSsr: boolean; previewBase?: GameMap };

export function createPuddleProps(scene: Scene, lightGrid: LightGridUniforms, wallHeight: number, loadMask: () => Texture) {
  const time = { value: 0 };
  const query = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
  const ssrOverride = query.get("puddleSSR");
  const surfaceOverride = query.get("surfaceSSR");
  const surfaceTest = query.get("surfaceSSRTest");
  const polishSurfaces = surfaceTest === "1" || surfaceTest === "cubemap";
  const floorRelativeCapture = query.get("roomCaptureHeight") === "eye";
  let precompileFirst = !import.meta.env.DEV || query.get("roomCapturePrecompile") !== "0";
  const deferPublication = !import.meta.env.DEV || query.get("roomCaptureDeferPublish") !== "0";
  const precompilePresentation = !import.meta.env.DEV || query.get("roomCapturePreparePresentation") !== "0";
  const prepareFilter = !import.meta.env.DEV || query.get("roomCapturePrepareFilter") !== "0";
  let ssrMode: ReturnType<typeof puddleSsrMode>;
  let ssr: ReturnType<typeof createPuddleSsr> | undefined;
  let ssrFailed = false;
  const debug = createRoomReflectionDebug(scene);
  const captures = new Map<ReflectionRoom, RoomCapture>();
  const failedRooms = new Set<ReflectionRoom>();
  const puddleMaterials = new Map<Mesh, { room?: ReflectionRoom; ripple: Vector3; material: MeshPhysicalMaterial }>();
  let mask: Texture | undefined;
  let base: MeshPhysicalMaterial | undefined;
  let geometry: PlaneGeometry | undefined;
  let roomFilter: PMREMGenerator | undefined;
  let captureInProgress: { room: ReflectionRoom; local: boolean; prepared?: Pick<RoomCapture, "metal" | "screenMetal">; job: ReturnType<typeof createIncrementalRoomCapture> } | undefined;
  let rooms: ReturnType<typeof reflectionRooms> | undefined;
  let roomStructureKey: GameMap["structureKey"];
  let previousMap: GameMap | undefined;
  let puddleSpecs: GameMap["props"];
  let puddleIndices: number[] = [];
  let captureInputs: string | undefined;
  let grid = lightGrid.faces[0].value;
  let revision = 0;
  const schedule = createRoomCaptureSchedule();

  function build(width: number, depth: number) {
    if (!geometry) {
      geometry = new PlaneGeometry(width, depth);
      geometry.rotateX(-Math.PI / 2);
    }
    mask ??= loadMask();
    base ??= createPuddleMaterial(mask, time);
    useLightGrid(base, lightGrid);
    const group = new Group();
    const mesh = new Mesh(geometry, base);
    mesh.name = PUDDLE_MESH;
    mesh.userData.excludeFromReflectionCapture = true;
    mesh.userData.pickTransparentProp = true;
    group.add(mesh);
    return group;
  }

  function release(capture: RoomCapture) {
    for (const { material } of capture.metal.values()) material.dispose();
    for (const { material } of capture.screenMetal.values()) material.dispose();
    capture.target.dispose();
    capture.cube?.dispose();
  }

  function cancelCapture() {
    const prepared = captureInProgress?.prepared;
    if (prepared) {
      for (const { material } of prepared.metal.values()) material.dispose();
      for (const { material } of prepared.screenMetal.values()) material.dispose();
    }
    captureInProgress?.job.dispose();
    captureInProgress = undefined;
  }

  function update(
    map: GameMap, renderer: WebGLRenderer, headlamp: PointLight, camera: PerspectiveCamera, now: number, elapsed: number,
    canCapture: boolean, surfaces: Iterable<Object3D>, objects: ReadonlyMap<number, Object3D>,
    visibleObjects: ReadonlyMap<number, Object3D>, metalEnabled: boolean,
    viewer: { x: number; z: number }, showDebug: boolean, mode: ReflectionMode, captureState: CaptureState,
  ) {
    const enabled = mode !== "off";
    const requestedSsr = puddleSsrMode(mode, ssrOverride);
    const surfaceScope = metalEnabled && surfaceSsrScope(mode, captureState.surfaceSsr, surfaceOverride);
    const passMode = requestedSsr ?? (surfaceScope && surfaceTest !== "cubemap" ? "hybrid" : undefined);
    if (ssrMode !== requestedSsr || Boolean(ssr) !== Boolean(passMode)) {
      cancelCapture();
      for (const capture of captures.values()) {
        for (const { material } of capture.screenMetal.values()) material.dispose();
        capture.screenMetal.clear();
      }
      ssr?.dispose();
      ssrMode = requestedSsr;
      ssr = passMode ? createPuddleSsr(passMode) : undefined;
      ssrFailed = false;
      for (const { material } of puddleMaterials.values()) material.dispose();
      puddleMaterials.clear();
    }
    if (!enabled && rooms) {
      cancelCapture();
      roomFilter?.dispose();
      roomFilter = undefined;
      for (const capture of captures.values()) release(capture);
      captures.clear();
      failedRooms.clear();
      rooms = previousMap = undefined;
      captureInputs = undefined;
    }
    if (!base && !metalEnabled && !showDebug) return;
    if (ssr) ssr.uniforms.uPuddleSsrReady.value = false;
    time.value = elapsed;
    const roomMap = captureState.previewBase ?? map;
    if (enabled && (!rooms || roomStructureKey !== roomMap.structureKey)) {
      cancelCapture();
      for (const capture of captures.values()) release(capture);
      captures.clear();
      // Keep the last built rooms and captures while flat edit previews are visible.
      rooms = reflectionRooms(roomMap, wallHeight, floorRelativeCapture);
      roomStructureKey = roomMap.structureKey;
    }
    const previousInputs = captureInputs;
    if (enabled && previousMap !== map) {
      previousMap = map;
      // Puddles are omitted from the capture. Their placement and ripple
      // settings can reuse the room texture without another six draws.
      const solidProps = (map.props ?? []).filter(spec => spec.prop !== PUDDLE_PROP);
      captureInputs = JSON.stringify([map.structureKey, renderedSpecs(solidProps), renderedSpecs(map.decals), map.lights]);
    }
    const sceneChanged = captureInputs !== previousInputs;
    if (sceneChanged || grid !== lightGrid.faces[0].value) {
      cancelCapture();
      grid = lightGrid.faces[0].value;
      revision++;
      failedRooms.clear();
      schedule.invalidate(now, sceneChanged, captureState.editing);
    }
    const nearest = new Map<ReflectionRoom, number>();
    const puddles = new Map<Mesh, { room?: ReflectionRoom; ripple?: PuddleRipple }>();
    const metals = new Map<Mesh, ReflectionRoom>();
    const screenReceivers = new Set<Mesh>();
    const surfaceTrace = surfaceTest === "cubemap" ? undefined : ssr;
    const addCandidate = (room: ReflectionRoom, position: Vector3) => {
      nearest.set(room, Math.min(position.distanceToSquared(camera.position), nearest.get(room) ?? Infinity));
    };
    const currentRoom = rooms?.(Math.round(viewer.x), Math.round(viewer.z));
    if (currentRoom && (metalEnabled || showDebug)) nearest.set(currentRoom, -1);
    if (puddleSpecs !== map.props) {
      puddleSpecs = map.props;
      puddleIndices = [];
      puddleSpecs?.forEach((spec, index) => {
        if (spec.prop === PUDDLE_PROP) puddleIndices.push(index);
      });
    }
    if (metalEnabled) for (const [index, object] of visibleObjects) {
      const spec = map.props?.[index];
      if (!spec || spec.prop === PUDDLE_PROP) continue;
      const room = rooms?.(spec.cell.x, spec.cell.y);
      if (!room) continue;
      for (const mesh of roomMetalMeshes(object)) { metals.set(mesh, room); addCandidate(room, object.position); }
    }
    for (const index of puddleIndices) {
      const spec = map.props![index];
      const object = objects.get(index);
      const mesh = object?.getObjectByName(PUDDLE_MESH) as Mesh | undefined;
      if (!object || !mesh) continue;
      const room = rooms?.(spec.cell.x, spec.cell.y);
      puddles.set(mesh, { room, ripple: spec.ripple });
      if (room && object.visible && ssrMode !== "only") addCandidate(room, object.position);
    }
    if (metalEnabled) {
      const matches = (material: Material) => hasRoomMetal(material) || supportsSurfaceSsr(material, polishSurfaces);
      for (const surface of surfaces) {
        const normal = surface.userData.facing?.n as Vector3 | undefined;
        if (!surface.visible || !normal) continue;
        const room = rooms?.(Math.round(surface.position.x + normal.x * 0.5), Math.round(surface.position.z + normal.z * 0.5));
        if (!room) continue;
        const useScreen = (surfaceTrace || polishSurfaces) && (surfaceScope === "all" || surfaceScope === surfaceSsrKind(normal.y));
        for (const mesh of roomMetalMeshes(surface, useScreen ? matches : undefined)) {
          metals.set(mesh, room);
          if (useScreen && (Array.isArray(mesh.material) ? mesh.material : [mesh.material])
            .some(material => supportsSurfaceSsr(material, polishSurfaces))) screenReceivers.add(mesh);
          addCandidate(room, surface.position);
        }
      }
    }
    if (canCapture && schedule.canCapture(now, !!captureState.previewBase, captureState.pendingWork)) {
      const activeRooms = [...nearest].sort((a, b) => a[1] - b[1]).slice(0, MAX_ROOMS).map(([room]) => room);
      if (captureInProgress && !activeRooms.includes(captureInProgress.room)) cancelCapture();
      const pending = captureInProgress?.room ?? activeRooms.find(room => {
        const capture = captures.get(room);
        return !failedRooms.has(room) && (capture?.revision !== revision || (room === currentRoom && !capture.local));
      });
      if (pending) {
        markEditorPerformance("room-capture-start");
        try {
          const current = captureInProgress ??= {
            room: pending,
            local: pending === currentRoom,
            job: createIncrementalRoomCapture(renderer, new Vector3(...pending.origin), ROOM_FACE_SIZE, precompileFirst, deferPublication, prepareFilter),
          };
          precompileFirst = false;
          // The generator owns reusable filtering buffers, while each room owns its output.
          roomFilter ??= new PMREMGenerator(renderer);
          const output = current.job.step(scene, surfaces, headlamp, lightGrid, roomFilter,
            precompilePresentation && !captures.has(pending) && renderer.extensions.has("KHR_parallel_shader_compile")
              ? texture => {
                const prepared = current.prepared = { metal: new Map(), screenMetal: new Map() };
                const restore: (() => void)[] = [];
                const receivers: Mesh[] = [];
                try {
                  for (const [mesh, room] of metals) {
                    if (room !== pending) continue;
                    const source = mesh.material;
                    restore.push(() => { mesh.material = source; });
                    mesh.material = bindRoomMaterial(mesh, room, texture, prepared);
                    receivers.push(mesh);
                  }
                  if (ssrMode !== "only") for (const [mesh, { room }] of puddles) {
                    const entry = puddleMaterials.get(mesh);
                    if (room !== pending || !entry || entry.room !== room) continue;
                    const { material } = entry;
                    const previous = material.envMap;
                    restore.push(() => { material.envMap = previous; material.needsUpdate = true; });
                    material.envMap = texture;
                    material.needsUpdate = true;
                    receivers.push(mesh);
                  }
                  return precompileReflectionMaterials(renderer, scene, camera, receivers);
                } catch (error) {
                  console.warn("Reflection material preparation failed:", error);
                } finally {
                  for (const reset of restore) reset();
                }
              } : undefined);
          if (output) {
            captureInProgress = undefined;
            schedule.started(now);
            markEditorPerformance("room-capture-complete");
            const previous = captures.get(pending);
            previous?.target.dispose();
            previous?.cube?.dispose();
            captures.set(pending, {
              ...output, metal: previous?.metal ?? current.prepared?.metal ?? new Map(),
              screenMetal: previous?.screenMetal ?? current.prepared?.screenMetal ?? new Map(),
              revision, local: current.local,
            });
            noteRoomCapturePublished(ROOM_FACE_SIZE);
            if (captures.size > MAX_ROOMS) {
              for (const [room, capture] of captures) {
                if (activeRooms.includes(room)) continue;
                captures.delete(room);
                release(capture);
                break;
              }
            }
          }
        } catch (error) {
          cancelCapture();
          schedule.started(now);
          roomFilter?.dispose();
          roomFilter = undefined;
          failedRooms.add(pending);
          console.warn("Puddle room capture failed:", error);
        } finally {
          markEditorPerformance("room-capture-end");
        }
      }
    } else cancelCapture();
    for (const [mesh, entry] of puddleMaterials) {
      if (puddles.has(mesh)) continue;
      entry.material.dispose();
      puddleMaterials.delete(mesh);
    }
    if (mask) for (const [mesh, { room, ripple }] of puddles) {
      const capture = room && captures.get(room);
      let entry = puddleMaterials.get(mesh);
      if (!entry || entry.room !== room) {
        entry?.material.dispose();
        const wave = new Vector3(1, 1, 1);
        const material = createPuddleMaterial(mask, time, room, wave, ssrMode ? ssr?.uniforms : undefined);
        useLightGrid(material, lightGrid);
        entry = { room, ripple: wave, material };
        puddleMaterials.set(mesh, entry);
      }
      entry.ripple.set(ripple?.speed ?? 1, ripple?.amplitude ?? 1, ripple?.density ?? 1);
      const texture = ssrMode === "only" ? null : capture?.target.texture ?? null;
      if (entry.material.envMap !== texture) {
        entry.material.envMap = texture;
        entry.material.needsUpdate = true;
      }
      mesh.material = entry.material;
    }
    if (ssr && !ssrFailed && canCapture && ((ssrMode && puddles.size) || (surfaceTrace && screenReceivers.size))) {
      const readyReceivers = surfaceTrace ? [...screenReceivers].filter(mesh => captures.has(metals.get(mesh)!)) : [];
      try { ssr.prepare(renderer, scene, camera, puddles.keys(), readyReceivers); }
      catch (error) { ssrFailed = true; console.warn("Puddle SSR prepass failed:", error); }
    }
    const bindings: [Mesh, Material | Material[]][] = [];
    for (const [mesh, room] of metals) {
      const capture = captures.get(room);
      if (!capture) continue;
      const source = mesh.material;
      bindings.push([mesh, source]);
      mesh.material = bindRoomMaterial(mesh, room, capture.target.texture, capture);
    }
    return () => { for (const [mesh, source] of bindings) mesh.material = source; };

    function bindRoomMaterial(mesh: Mesh, room: ReflectionRoom, texture: Texture, variants: Pick<RoomCapture, "metal" | "screenMetal">) {
      const source = mesh.material;
      const screen = screenReceivers.has(mesh) ? { uniforms: surfaceTrace?.uniforms, polish: polishSurfaces } : undefined;
      const bind = (material: Material) => {
        if (screen && supportsSurfaceSsr(material, polishSurfaces)) {
          return syncRoomMetal(material, texture, room, variants.screenMetal, screen);
        }
        return hasRoomMetal(material) ? syncRoomMetal(material, texture, room, variants.metal) : material;
      };
      return Array.isArray(source) ? source.map(bind) : bind(source);
    }
  }

  function showCubeAt(x?: number, z?: number) {
    const room = x !== undefined && z !== undefined ? rooms?.(Math.round(x), Math.round(z)) : undefined;
    debug.update(room && captures.get(room)?.cube?.texture, room?.origin);
  }

  function invalidateDoor(x: number, z: number) {
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const room = rooms?.(x + dx, z + dz);
      if (!room) continue;
      if (captureInProgress?.room === room) cancelCapture();
      const capture = captures.get(room);
      if (capture) capture.revision = -1;
      failedRooms.delete(room);
    }
  }

  return { build, update, showCubeAt, invalidateDoor, dispose() {
    debug.dispose();
    cancelCapture();
    ssr?.dispose();
    roomFilter?.dispose();
    geometry?.dispose();
    base?.dispose();
    for (const { material } of puddleMaterials.values()) material.dispose();
    puddleMaterials.clear();
    for (const capture of captures.values()) release(capture);
    captures.clear();
  } };
}
