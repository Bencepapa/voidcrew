import type { ViewportSettings } from "./settings";
import * as THREE from "three";
import type { DoorSpec } from "../../game/types";
import { DOOR_OPENING, doorLeafMotion } from "../../game/doorTypes";
import { useLightGrid, type LightGridUniforms } from "../lightGrid";
import { buildModelObject } from "./propModelAsset";
import { type WallKit, LOD_DISTANCE, LOD_FACTOR } from "./walls";
import { FACING_ROTATION, DOOR_FRAME_HALF_DEPTH, DOOR_PANEL_HALF_DEPTH, DOOR_PANEL_OVERLAP } from "./constants";
import type { createReliefGeometry } from "./reliefGeometry";
import type { DoorCell, DoorCells } from "./doorCells";
import { lightObjectMaterials } from "./materials";
import { preloadPictures, textureSetUrls } from "./preload";
import { DOOR_HALVES, doorFaceHalf, type DoorHalf } from "../doorHalf";

// Doors: a door cell holds one door at its center, across the passage, so
// the doorway reads as a thick bulkhead with a shallow alcove on each side.
// The frame is a two-sided slab (two relief halves back to back, their
// opening's jambs meeting at the center plane); the panel is a thinner
// two-sided slab inside it, recessed behind the frame's faces, that slides
// up into the ceiling to open.
interface StructuralDoorsContext {
  settings: ViewportSettings;
  doorPanelsRef: { readonly current: Map<string, THREE.Object3D[]> };
  doorAnimsRef: { readonly current: Map<string, unknown> };
  openDoorsRef: { readonly current: ReadonlySet<string> };
  disposed: boolean;
  group: THREE.Group;
  track: <T>(work: Promise<T> | (() => Promise<T>)) => Promise<T>;
  wallHeight: number;
  reliefDepth: number;
  doors: DoorCells;
  loadTexture: (url: string) => Promise<unknown>;
  floorY: (x: number, y: number) => number;
  buildRelief: ReturnType<typeof createReliefGeometry>["buildRelief"];
  lodScale: number;
  labeledPanelMaterial: (spec: DoorSpec, kit: WallKit, split: boolean) => Promise<THREE.MeshStandardMaterial>;
  doorGroups: Map<string, THREE.Object3D<THREE.Object3DEventMap>>;
  lightGrid: LightGridUniforms;
  ownMaterials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
}

export function createStructuralDoors(context: StructuralDoorsContext) {
  const {
    settings,
    doorPanelsRef, doorAnimsRef, openDoorsRef, group, track, wallHeight, reliefDepth, doors,
    floorY, buildRelief, lodScale, labeledPanelMaterial, lightGrid, ownMaterials, geometries,
  } = context;

  // Doors are always relief (a frame needs its cut-out opening), whatever
  // the wall type. The frame is built first: the panel is sized to fit its
  // opening.
  // A frame (and often a panel) has holes, so it's built stepped from the
  // full height grid whatever the smooth wall detail - a door cost as much
  // as several walls at any graphics setting. Its grid is made coarser
  // with the setting instead (none at the highest: 64 cells), and it gets
  // a distant version like the walls (a grid LOD_FACTOR times coarser
  // still) - the opening stays crisp: a coarser cell is a hole when most
  // of it is. (64: the highest wall detail setting)
  const doorCoarse = Math.max(1, Math.round(64 / (settings.doorDetail > 0 ? settings.doorDetail : settings.wallDetail)));
  const doorFarCoarse = doorCoarse * LOD_FACTOR;
  // a door part: its mesh, or the near/far pair when it has a far version
  const doorPart = (geo: THREE.BufferGeometry, far: THREE.BufferGeometry | null, mat: THREE.Material[]) => {
    const mesh = new THREE.Mesh(geo, mat);
    if (!far) return mesh;
    const lod = new THREE.LOD();
    lod.addLevel(mesh, 0);
    lod.addLevel(new THREE.Mesh(far, mat), LOD_DISTANCE * lodScale);
    return lod;
  };
  // The hybrid experiment (the map's relief mode: smooth): doors and frames as
  // smooth meshes with the holes' quads left out and the pixel edge cut by
  // the diffuse's alpha - the same mesh builder for near and far, the far
  // one with fewer cells (never below 8).
  const hybrid = settings.reliefMode === "smooth";
  const hybridFarLod = Math.max(1, Math.min(LOD_FACTOR, Math.floor(settings.wallDetail / 8)));
  // (the door kits are the doors' own: no wall shares their materials)
  const cutout = (mat: THREE.Material) => {
    mat.alphaTest = 0.5;
    mat.needsUpdate = true;
  };
  // Prop and item kits are separate from the walls. A smooth cutout
  // keeps the original silhouette, even on a small relief grid.
  function buildPropRelief(kit: WallKit, shape: Parameters<typeof buildRelief>[1], cells = 32) {
    if (!hybrid) return buildRelief(kit, shape);
    if (!kit.wallMat.alphaTest) cutout(kit.wallMat);
    return buildRelief(kit, { ...shape, coarse: undefined, hybrid: true, smoothCells: cells });
  }
  // a door part's relief shape: stepped (a grid made coarser with the graphics
  // setting, and a still coarser one far) or hybrid
  const doorShape = <S extends object>(shape: S, far: boolean) =>
    hybrid
      ? { ...shape, hybrid: true, ...(settings.doorDetail > 0 ? { smoothCells: settings.doorDetail, exactCells: true } : {}), ...(far ? { lodOnly: true, smoothLod: hybridFarLod } : {}) }
      : { ...shape, coarse: far ? doorFarCoarse : doorCoarse, ...(far ? { lodOnly: true } : {}) };
  // what each door standing in the scene owns, let go of when it is replaced
  const owned = new Map<string, { group: THREE.Group; materials: THREE.MeshStandardMaterial[]; geometries: THREE.BufferGeometry[] }>();
  const withFar = !!lodScale && !(hybrid && hybridFarLod <= 1);
  // Keep the leaf clear of the floor relief when shut.
  const panelLift = reliefDepth / 2 + 0.005;

  function remove(key: string) {
    const old = owned.get(key);
    if (!old) return;
    owned.delete(key);
    group.remove(old.group);
    const drop = <T>(list: T[], gone: readonly T[]) => {
      for (const one of gone) if (list.includes(one)) list.splice(list.indexOf(one), 1);
    };
    drop(ownMaterials, old.materials);
    drop(geometries, old.geometries);
    for (const material of old.materials) {
      // (a label is painted on a picture of its own)
      if (material.map instanceof THREE.CanvasTexture) material.map.dispose();
      material.dispose();
    }
    for (const geometry of old.geometries) geometry.dispose();
  }

  // Builds these doors, each put in the place of the one standing there once it is whole.
  async function build(cells: Iterable<DoorCell>) {
    const frameShape = {
      height: wallHeight,
      flushEdges: false,
      // the opening's jambs reach back to the center plane, where they
      // meet the other half's
      holeBackZ: -DOOR_FRAME_HALF_DEPTH,
    };
    interface Frame { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null; width: number; height: number; centerX: number }
    const frames = new Map<WallKit, Frame>();
    const frameOf = async (kit: WallKit) => {
      const made = frames.get(kit);
      if (made) return made;
      if (hybrid && !kit.wallMat.alphaTest) cutout(kit.wallMat);
      const relief = await buildRelief(kit, doorShape(frameShape, false));
      if (!relief || context.disposed) return;
      const far = withFar ? await buildRelief(kit, doorShape(frameShape, true)) : null;
      const hole = relief.holeBounds ?? { minX: -0.35, maxX: 0.35, maxY: wallHeight * 0.3 };
      const frame: Frame = {
        near: relief.geometry, far: far?.geometry ?? null,
        width: hole.maxX - hole.minX + 2 * DOOR_PANEL_OVERLAP,
        height: wallHeight / 2 + hole.maxY + DOOR_PANEL_OVERLAP,
        centerX: (hole.minX + hole.maxX) / 2,
      };
      frames.set(kit, frame);
      return frame;
    };
    // (leaves are shared by the frames that leave the same opening)
    const panelGeos = new Map<string, Map<WallKit, { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null }>>();

    for (const cell of cells) {
      if (context.disposed) return;
      const { spec, frameKit, leafKit, look } = cell;
      // (a model that doesn't load leaves the relief frame in its place)
      const model = look.model?.model ? await buildModelObject(look.model.model, [1, wallHeight, 1], look.model.modelYaw)
        .catch(error => { console.warn("Door frame model failed:", error); return null; }) : null;
      if (context.disposed) return;
      if (model) {
        for (const material of model.materials) {
          useLightGrid(material, lightGrid);
          ownMaterials.push(material);
        }
        geometries.push(...model.geometries);
      }
      const frame = model ? {
        width: (look.model!.openingWidth ?? DOOR_OPENING.width) + 2 * DOOR_PANEL_OVERLAP,
        height: (look.model!.openingHeight ?? DOOR_OPENING.height) * wallHeight + DOOR_PANEL_OVERLAP,
        centerX: 0,
      } : await frameOf(frameKit);
      if (!frame) continue;
      const materials: THREE.MeshStandardMaterial[] = [...model?.materials ?? []];
      const opening = `${frame.width}x${frame.height}`;
      let leaves = panelGeos.get(opening);
      if (!leaves) panelGeos.set(opening, leaves = new Map());
      const halves = look.motion.motion === "split" ? DOOR_HALVES : [undefined];
      const splitKits = doors.halvesOf(leafKit);
      const faces = new Map<DoorHalf | undefined, { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null; materials: THREE.Material[] }>();
      for (const half of halves) {
        const kit = half === undefined ? leafKit : splitKits!.get(half)!;
        if (hybrid && !kit.wallMat.alphaTest) cutout(kit.wallMat);
        let leaf = leaves.get(kit);
        if (!leaf) {
          const shape = {
            width: half === undefined ? frame.width : frame.width / 2,
            height: Math.max(0.01, frame.height - panelLift),
            flushEdges: false,
            ...(half !== undefined && { doorHalf: half, holeBackZ: -DOOR_PANEL_HALF_DEPTH }),
          };
          const near = await buildRelief(kit, doorShape(shape, false));
          if (!near || context.disposed) break;
          const far = withFar ? await buildRelief(kit, doorShape(shape, true)) : null;
          leaf = { near: near.geometry, far: far?.geometry ?? null };
          leaves.set(kit, leaf);
        }
        const front = spec.label || spec.kind === "lift" ? await labeledPanelMaterial(spec, kit, half !== undefined) : kit.wallMat;
        if (front !== kit.wallMat) materials.push(front);
        faces.set(half, { ...leaf, materials: [front, kit.sideMat] });
      }
      if (context.disposed) return;
      if (faces.size !== halves.length) continue;
      const door = new THREE.Group();
      door.position.set(cell.x, floorY(cell.x, cell.z), cell.z);
      // local +Z = the side the door faces; moved that way to where it
      // stands in its cell (see DoorSpec.offset)
      door.rotation.y = FACING_ROTATION[spec.facing];
      door.translateZ(spec.offset ?? 0);
      // the map editor picks it by this
      door.userData.doorCell = { x: cell.x, y: cell.z };

      // two halves back to back, each facing out of one side
      if (model) door.add(model.object);
      else {
        const relief = frame as Frame;
        for (const side of [1, -1]) {
          const frameHalf = doorPart(relief.near, relief.far, [frameKit.wallMat, frameKit.sideMat]);
          frameHalf.position.set(0, wallHeight / 2, side * DOOR_FRAME_HALF_DEPTH);
          frameHalf.rotation.y = side === 1 ? 0 : Math.PI;
          door.add(frameHalf);
        }
      }

      const open = openDoorsRef.current.has(cell.key);
      const sliders = halves.map(half => {
        const motion = doorLeafMotion(look.motion, frame.width, frame.height, frame.centerX, half);
        const slider = new THREE.Group();
        for (const side of DOOR_HALVES) {
          const face = faces.get(half === undefined ? undefined : doorFaceHalf(half, side))!;
          const panelFace = doorPart(face.near, face.far, face.materials);
          panelFace.position.set(half === undefined ? frame.centerX - motion.closedX : 0, (frame.height + panelLift) / 2, side * DOOR_PANEL_HALF_DEPTH);
          panelFace.rotation.y = side === 1 ? 0 : Math.PI;
          slider.add(panelFace);
        }
        const closedPos = new THREE.Vector3(motion.closedX, 0, 0);
        const openPos = new THREE.Vector3(motion.openX, motion.openY, 0);
        slider.position.copy(open ? openPos : closedPos);
        slider.rotation.y = open ? motion.openYaw : 0;
        const openScale = motion.openScale ?? 1;
        slider.scale.x = open ? openScale : 1;
        slider.userData = { open, openPos, closedPos, openYaw: motion.openYaw, openScale };
        door.add(slider);
        return slider;
      });
      lightObjectMaterials(door, lightGrid);
      remove(cell.key);
      group.add(door);
      owned.set(cell.key, { group: door, materials, geometries: model?.geometries ?? [] });
      context.doorGroups.set(cell.key, door);
      doorAnimsRef.current.delete(cell.key);
      doorPanelsRef.current.set(cell.key, sliders);
    }
  }

  let queue: Promise<void> = Promise.resolve();
  if (doors.cells.size) queue = track(() => build([...doors.cells.values()])).catch(err => console.error("Door build failed:", err));

  /**
   * The look of the doors has changed (a type edited, a texture's new files, another type picked): the matching ones are
   * made anew, each standing as it was until then. Settles with their cells' keys.
   */
  function refresh(matches: (cell: DoorCell) => boolean, textures: ReadonlySet<string> = new Set()): Promise<string[]> {
    const work = queue.then(async () => {
      const stale = [...doors.cells.values()].filter(cell => matches(cell) || usesTexture(cell, textures));
      if (!stale.length || context.disposed) return [];
      const looks = stale.map(({ x, z }) => doors.lookAt(x, z).look);
      await preloadPictures(looks.flatMap(({ frame, leaf }) => [...textureSetUrls(frame), ...textureSetUrls(leaf)]), context.loadTexture);
      if (context.disposed) return [];
      doors.renew(textures);
      await build(stale.map(({ x, z }) => doors.read(x, z)));
      if (context.disposed) return [];
      doors.sweep();
      return stale.map(({ key }) => key);
    });
    queue = work.then(() => {}, () => {});
    return work;
  }
  // (one that would wear it, now that it is there, too)
  const usesTexture = (cell: DoorCell, ids: ReadonlySet<string>) => ids.size > 0 &&
    [cell.look, doors.lookAt(cell.x, cell.z).look].some(({ frame, leaf }) => ids.has(frame) || ids.has(leaf));

  return { hybrid, buildPropRelief, refresh, wears: (id: string) => [...doors.cells.values()].some(cell => usesTexture(cell, new Set([id]))) };
}
