import type { ViewportSettings } from "./settings";
import * as THREE from "three";
import type { DoorSpec } from "../../game/types";
import { DOOR_OPENING, doorLeafMotion, type DoorType } from "../../game/doorTypes";
import { useLightGrid, type LightGridUniforms } from "../lightGrid";
import { buildModelObject } from "./propModelAsset";
import type { TextureSetId } from "../textureSets";
import { type WallKit, LOD_DISTANCE, LOD_FACTOR } from "./walls";
import { FACING_ROTATION, DOOR_FRAME_HALF_DEPTH, DOOR_PANEL_HALF_DEPTH, DOOR_PANEL_OVERLAP } from "./constants";
import type { createReliefGeometry } from "./reliefGeometry";
import { DOOR_HALVES, doorFaceHalf, type DoorHalf } from "../doorHalf";

export interface DoorCell {
  x: number;
  z: number;
  spec: DoorSpec;
  key: string;
  frameKit: WallKit;
  leafKit: WallKit;
  // a GLB frame instead of the relief one, with the opening it leaves
  model?: Pick<DoorType, "model" | "modelYaw" | "openingWidth" | "openingHeight">;
  motion: Pick<DoorType, "motion" | "hinge" | "swingTo" | "angle">;
}

interface StructuralDoorsContext {
  settings: ViewportSettings;
  doorPanelsRef: { readonly current: Map<string, THREE.Object3D[]> };
  openDoorsRef: { readonly current: ReadonlySet<string> };
  disposed: boolean;
  group: THREE.Group;
  track: <T>(work: Promise<T> | (() => Promise<T>)) => Promise<T>;
  wallHeight: number;
  reliefDepth: number;
  frameKits: Map<TextureSetId, WallKit>;
  panelKits: Map<TextureSetId, WallKit>;
  splitPanelKits: ReadonlyMap<WallKit, ReadonlyMap<DoorHalf, WallKit>>;
  doorCells: DoorCell[];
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
    doorPanelsRef, openDoorsRef, group, track, wallHeight, reliefDepth, frameKits, panelKits, doorCells,
    floorY, buildRelief, lodScale, labeledPanelMaterial, splitPanelKits, lightGrid, ownMaterials, geometries,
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
  if (hybrid) {
    for (const kit of frameKits.values()) cutout(kit.wallMat);
    for (const kit of panelKits.values()) cutout(kit.wallMat);
    for (const kits of splitPanelKits.values()) for (const kit of kits.values()) cutout(kit.wallMat);
  }
  // a door part's relief shape: stepped (a grid made coarser with the graphics
  // setting, and a still coarser one far) or hybrid
  const doorShape = <S extends object>(shape: S, far: boolean) =>
    hybrid
      ? { ...shape, hybrid: true, ...(settings.doorDetail > 0 ? { smoothCells: settings.doorDetail, exactCells: true } : {}), ...(far ? { lodOnly: true, smoothLod: hybridFarLod } : {}) }
      : { ...shape, coarse: far ? doorFarCoarse : doorCoarse, ...(far ? { lodOnly: true } : {}) };
  if (doorCells.length) {
    track(async () => {
      const frameShape = {
        height: wallHeight,
        flushEdges: false,
        // the opening's jambs reach back to the center plane, where they
        // meet the other half's
        holeBackZ: -DOOR_FRAME_HALF_DEPTH,
      };
      const withFar = lodScale && !(hybrid && hybridFarLod <= 1);
      interface Frame { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null; width: number; height: number; centerX: number }
      const frames = new Map<WallKit, Frame>();
      for (const kit of frameKits.values()) {
        const frame = await buildRelief(kit, doorShape(frameShape, false));
        if (!frame || context.disposed) continue;
        const far = withFar ? await buildRelief(kit, doorShape(frameShape, true)) : null;
        const hole = frame.holeBounds ?? { minX: -0.35, maxX: 0.35, maxY: wallHeight * 0.3 };
        frames.set(kit, {
          near: frame.geometry, far: far?.geometry ?? null,
          width: hole.maxX - hole.minX + 2 * DOOR_PANEL_OVERLAP,
          height: wallHeight / 2 + hole.maxY + DOOR_PANEL_OVERLAP,
          centerX: (hole.minX + hole.maxX) / 2,
        });
      }
      // Keep the leaf clear of the floor relief when shut.
      const panelLift = reliefDepth / 2 + 0.005;
      // (leaves are shared by the frames that leave the same opening)
      const panelGeos = new Map<string, Map<WallKit, { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null }>>();

      for (const cell of doorCells) {
        if (context.disposed) return;
        const { spec, frameKit, leafKit } = cell;
        // (a model that doesn't load leaves the relief frame in its place)
        const model = cell.model?.model ? await buildModelObject(cell.model.model, [1, wallHeight, 1], cell.model.modelYaw)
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
          width: (cell.model!.openingWidth ?? DOOR_OPENING.width) + 2 * DOOR_PANEL_OVERLAP,
          height: (cell.model!.openingHeight ?? DOOR_OPENING.height) * wallHeight + DOOR_PANEL_OVERLAP,
          centerX: 0,
        } : frames.get(frameKit);
        if (!frame) continue;
        const opening = `${frame.width}x${frame.height}`;
        let leaves = panelGeos.get(opening);
        if (!leaves) panelGeos.set(opening, leaves = new Map());
        const halves = cell.motion.motion === "split" ? DOOR_HALVES : [undefined];
        const splitKits = splitPanelKits.get(leafKit);
        const faces = new Map<DoorHalf | undefined, { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null; materials: THREE.Material[] }>();
        for (const half of halves) {
          const kit = half === undefined ? leafKit : splitKits!.get(half)!;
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
        context.doorGroups.set(cell.key, door);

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
          const motion = doorLeafMotion(cell.motion, frame.width, frame.height, frame.centerX, half);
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
          slider.userData = { open, openPos, closedPos, openYaw: motion.openYaw };
          door.add(slider);
          return slider;
        });
        group.add(door);
        doorPanelsRef.current.set(cell.key, sliders);
      }
    }).catch((err) => console.error("Door build failed:", err));
  }

  return { hybrid, buildPropRelief };
}
