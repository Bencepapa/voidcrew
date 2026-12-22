import * as THREE from "three";
import { propEdit } from "../../editor/propEditState";
import { fenceFormOf, type FenceModelSpec } from "../../game/fences";
import { sourceKeys } from "../../game/operables";
import { operableView } from "../../game/operableStore";
import { PROP_TYPES, propHeight, propPlacement } from "../../game/props";
import type { GameMap, PropSpec } from "../../game/types";
import { setOperablePose, stopOperablePose } from "../operableModel";
import type { LightGridUniforms } from "../lightGrid";
import { profTask, profWork } from "./frameProfiler";
import { isTextureSetId, type TextureSetId } from "../textureSets";
import type { createFenceMarkers } from "./fenceMarkers";
import { lightObjectMaterials } from "./materials";
import { createPropAlphaMaterial, updatePropAlphaMaterial } from "./propAlpha";
import { propBuildInput } from "./propModelInputs";
import type { createPropModels } from "./propModels";
import { getPlacedPropShadow, placePropShadow } from "./propShadows";
import { retextured } from "./propRetexture";
import type { createReliefGeometry } from "./reliefGeometry";
import type { createStructuralProps } from "./structuralProps";
import { freezeStaticProp } from "./staticPropTransforms";
import { refreshStaticPropPlacement } from "./staticSceneMatrices";
import type { WallKit } from "./walls";
import type { createFloorOpenings, FloorOpening, FloorOpeningSource } from "./floorOperableGeometry";
import type { FloorOperableInput } from "./operableFloorSurface";
import type { SwitchSpriteImages } from "../../game/switchSprite";
import { createPlateSupport } from "./plateSupport";

export function createPropScene(deps: {
  map: GameMap;
  group: THREE.Group;
  wallHeight: number;
  reliefDepth: number;
  primarySet: TextureSetId;
  floorY: (x: number, y: number) => number;
  puddleLift: number;
  wallKitFor: (id: TextureSetId) => WallKit;
  buildPillar: ReturnType<typeof createStructuralProps>["buildPillar"];
  buildChamfer: ReturnType<typeof createStructuralProps>["buildChamfer"];
  buildFence: ReturnType<typeof createPropModels>["buildFence"];
  buildPropTemplate: ReturnType<typeof createPropModels>["buildPropTemplate"];
  bindPropShadow: ReturnType<typeof createPropModels>["shadows"]["bind"];
  onPropFarChanged: () => void;
  addPropLods: ReturnType<typeof createReliefGeometry>["addPropLods"];
  onModelReady?: (model: THREE.Group) => void;
  lightGrid: LightGridUniforms;
  track: <T>(work: Promise<T> | (() => Promise<T>)) => Promise<T>;
  fences: Pick<ReturnType<typeof createFenceMarkers>, "clear" | "syncFenceMarker">;
  editModeRef: { current: boolean };
  propWiresRef: { current: (() => void) | null };
  floorOpenings: ReturnType<typeof createFloorOpenings>;
  floorSetAt: (map: Parameters<typeof propBuildInput>[0], x: number, y: number) => string | undefined;
}) {
  const { map, group, wallHeight, reliefDepth, primarySet, floorY, wallKitFor, buildPillar, buildChamfer, buildFence, buildPropTemplate, addPropLods, lightGrid, track, fences, editModeRef, propWiresRef } = deps;

  const modelInputs = {
    wallHeight, primarySet, isTextureSetId, propTypes: PROP_TYPES, propHeight,
    floorSetAt: deps.floorSetAt,
  };

  // the props placed, by index in the map's props (the editor's selection)
  const propObjects = new Map<number, THREE.Object3D>();
  const plateSupport = createPlateSupport();
  const alphaMaterials = new WeakMap<THREE.Object3D, THREE.MeshStandardMaterial>();
  const attachmentProps = new Map<number, THREE.Object3D[]>();
  let attachmentPresence: ReadonlySet<string> | null = null;
  const markedProps = new Set<number>();
  // (built again, in place, when the props change - see applyProps)
  let propsVersion = 0;
  let placementRevision = 0;
  // The models, built once per deck and cloned for each prop: a type in a
  // texture, and a pillar or a chamfer per height and texture set too (see
  // propBuildKey). A prop dragged in the editor gets its model from here at
  // once instead of waiting for a new build at every step.
  const propModels = new Map<string, Promise<THREE.Group | null>>();
  async function finishModel(model: THREE.Group | null) {
    if (model) {
      await addPropLods(model);
      lightObjectMaterials(model, lightGrid);
      deps.onModelReady?.(model);
    }
    return model;
  }
  const buildModel = profTask("propModelBuild", (key: string, floor?: FloorOperableInput, sprite?: SwitchSpriteImages): Promise<THREE.Group | null> => {
    if (key.startsWith("fence|")) {
      const fenceMade = buildFence(JSON.parse(key.slice(6)) as FenceModelSpec).then(finishModel);
      propModels.set(key, fenceMade);
      return fenceMade;
    }
    const [name, texture, h, setId] = key.split("|");
    const type = retextured(PROP_TYPES[name], texture || undefined, isTextureSetId);
    const build =
      type.kind === "pillar"
        ? buildPillar(type, Number(h), setId)
        : type.kind === "chamfer"
          ? buildChamfer(type, wallKitFor(setId as TextureSetId), Number(h))
          : buildPropTemplate(type, h === "alpha", floor, sprite);
    const model = build.then(finishModel);
    propModels.set(key, model);
    return model;
  });
  function updateAttachmentVisibility(index: number, meshes: THREE.Object3D[]) {
    const far = farProps.has(index);
    for (const mesh of meshes) {
      mesh.visible = editModeRef.current || (!far && (attachmentPresence === null ||
        attachmentPresence.has(`${index}:${mesh.userData.attachmentId}`)));
    }
  }

  // The props a far vegetation impostor stands in for (see vegetationImpostors.ts):
  // taken out of the scene graph altogether, so they cost nothing a frame - no
  // render-list walk, no sight pass, no matrix walk (their matrices are frozen,
  // see staticPropTransforms.ts, and stay right while they're out)
  const farProps = new Set<number>();
  const setPropFar = profWork("propLodSwap", (index: number, far: boolean) => {
    if (far === farProps.has(index)) return;
    if (far) farProps.add(index);
    else farProps.delete(index);
    const prop = propObjects.get(index);
    if (!prop) return;
    if (far) group.remove(prop);
    else if (!prop.parent) {
      group.add(prop);
      refreshStaticPropPlacement(prop);
    }
    deps.onPropFarChanged();
  });

  function setAttachmentPresence(present: ReadonlySet<string> | null) {
    attachmentPresence = present;
    for (const [index, meshes] of attachmentProps) updateAttachmentVisibility(index, meshes);
  }

  // a prop's object where its spec puts it
  function placeProp(obj: THREE.Object3D, spec: PropSpec, fencePose: ReturnType<typeof propBuildInput>["fencePose"]) {
    const type = PROP_TYPES[spec.prop];
    const { x, z, yaw } = propPlacement(spec);
    const floor = !!obj.userData.floorOpening;
    const elevation = floor ? 0 : spec.elevation ?? 0;
    const surfaceLift = type.kind === "puddle" ? deps.puddleLift : 0;
    obj.position.set(x, floorY(spec.cell.x, spec.cell.y) + elevation * wallHeight + surfaceLift, z);
    obj.rotation.y = floor ? 0 : -yaw;
    // (bigger or smaller: a pillar only wider - it still fills its room)
    // (a fence or block piece is the size its settings say: its bodies don't scale)
    const scale = floor || type.kind === "fence" ? 1 : spec.scale ?? 1;
    obj.scale.set(scale, type.kind === "pillar" ? 1 : scale, scale);
    if (fencePose && obj.userData.propKey?.startsWith("fence|")) {
      const model = obj.children[0];
      model.position.set(fencePose.x, 0, fencePose.z);
      model.rotation.y = fencePose.yaw;
    }
    if (!alphaMaterials.has(obj)) placePropShadow(obj, type, elevation, reliefDepth + 0.006 - elevation * wallHeight);
    obj.userData.propPlacementRevision = (obj.userData.propPlacementRevision ?? 0) + 1;
  }
  // the props as last applied (a build finishing late places its prop where
  // the prop is by then, not where it was when the build began)
  let propSpecs: PropSpec[] = map.props ?? [];
  let propsMap = map;
  function syncFloorOpenings() {
    const openings = new Map<string, FloorOpeningSource>();
    plateSupport.clear();
    propSpecs.forEach((spec, index) => {
      const object = propObjects.get(index);
      const opening = object?.userData.floorOpening as FloorOpening | undefined;
      const tile = object?.getObjectByName("floor_tile");
      if (!object || !opening || !tile) return;
      const key = `${spec.cell.x},${spec.cell.y}`;
      tile.visible = !openings.has(key);
      if (tile.visible) {
        openings.set(key, { opening, isVisible: () => object.parent === group && object.visible && tile.visible });
        plateSupport.add(key, object);
      }
    });
    deps.floorOpenings.sync(openings);
  }
  // One prop's object, built (or cloned from the model) and put in the scene
  // in place of the one it had, if any - which stays until then, so a prop
  // being rebuilt (a pillar dragged into a taller room) never blinks out.
  function buildProp(m: GameMap, index: number) {
    const spec = m.props?.[index];
    const definition = spec && PROP_TYPES[spec.prop];
    if (!spec || !definition) return;
    const texture = spec.texture ?? ("texture" in definition ? definition.texture : undefined);
    if (texture && /^(scifi|fantasy)_shared_/.test(texture) && !isTextureSetId(texture)) return;
    // (a fence's top and decoration textures too)
    if (definition.kind === "fence" && [spec.fence?.top, spec.fence?.deco?.texture].some((id) => id && /^(scifi|fantasy)_shared_/.test(id) && !isTextureSetId(id))) return;
    const version = propsVersion;
    const { key, floor, sprite } = propBuildInput(m, spec, index, modelInputs);
    const model = propModels.get(key) ?? buildModel(key, floor, sprite);
    const install = profTask("propModelInstall", (made: THREE.Group | null) => {
      // (its type changed while this was being built: the newer model places it)
      if (!made || version !== propsVersion || propModels.get(key) !== model) return;
      const now = propSpecs[index];
      // (changed again meanwhile into something else: that build places it)
      if (!now || !PROP_TYPES[now.prop]) return;
      const placement = propBuildInput(propsMap, now, index, modelInputs);
      if (placement.key !== key) return;
      const clone = made.clone();
      const prop = placement.fencePose ? new THREE.Group().add(clone) : clone;
      if (key.endsWith("|alpha") && !placement.fencePose) {
        const material = createPropAlphaMaterial(prop.getObjectByName("propBillboard") ?? prop, lightGrid);
        if (material) {
          alphaMaterials.set(prop, material);
          updatePropAlphaMaterial(material, now);
        }
      } else deps.bindPropShadow(prop);
      prop.userData.prop = true;
      // the editor picks it by this (its index in the map's props)
      prop.userData.propIndex = index;
      prop.userData.propType = now.prop;
      prop.userData.propKey = key;
      placeProp(prop, now, placement.fencePose);
      const old = propObjects.get(index);
      if (old) {
        stopOperablePose(old);
        alphaMaterials.get(old)?.dispose();
        getPlacedPropShadow(old)?.legacy?.material.dispose();
        removePropWires(old);
        group.remove(old);
        markedProps.delete(index);
        // (a hidden layer stays hidden)
        prop.visible = old.visible;
      }
      const attachments = prop.children.filter(child => child.name === "propAttachment");
      if (attachments.length) {
        attachmentProps.set(index, attachments);
        updateAttachmentVisibility(index, attachments);
      } else attachmentProps.delete(index);
      propObjects.set(index, prop);
      // (far: kept out of the scene until it comes near - see setPropFar)
      if (!farProps.has(index)) group.add(prop);
      if (old?.userData.floorOpening || prop.userData.floorOpening) syncFloorOpenings();
      if (PROP_TYPES[now.prop].kind === "operable") syncOperables(false);
      // (a fence's floor mark: shown while editing)
      fences.syncFenceMarker(index, prop);
      addCurrentPropWires(prop);
      freezeStaticProp(prop, PROP_TYPES[now.prop].kind, group);
      placementRevision++;
    });
    return track(async () => install(await model)).catch((err) => console.error("Prop build failed:", err));
  }
  function buildProps(m: GameMap) {
    propSpecs = m.props ?? [];
    propsMap = m;
    for (let index = 0; index < propSpecs.length; index++) buildProp(m, index);
  }
  buildProps(map);
  // The operable props' poses follow the game's state (see operableStore.ts): a lever down, a button sunk, a plate pressed
  function syncOperables(animate: boolean) {
    const view = operableView.get();
    const keys = sourceKeys(propsMap).props;
    for (const [index, obj] of propObjects) {
      if (PROP_TYPES[propSpecs[index]?.prop]?.kind !== "operable") continue;
      const key = keys.get(index);
      setOperablePose(obj, !!key && view.mapId === propsMap.id && !!view.on[key], animate);
    }
  }
  const offOperables = operableView.subscribe(() => syncOperables(true));
  // the props gone from the scene (before they're built anew)
  function clearProps() {
    propsVersion++;
    for (const obj of propObjects.values()) {
      stopOperablePose(obj);
      alphaMaterials.get(obj)?.dispose();
      getPlacedPropShadow(obj)?.legacy?.material.dispose();
      removePropWires(obj);
      group.remove(obj);
    }
    propObjects.clear();
    plateSupport.clear();
    farProps.clear();
    deps.floorOpenings.sync(new Map());
    attachmentProps.clear();
    fences.clear();
    markedProps.clear();
  }
  // The map's props changed (the editor): a prop that's still the same model
  // (moved, turned, raised, scaled - into another cell too) is just set
  // again where it is now; one whose model changed (another type, texture,
  // or a pillar in a room of another height) is built anew in its place; an
  // added one is built. Only when props were taken out (the indices shift)
  // are they all built afresh (the models are cached, so it's quick).
  function applyProps(next: GameMap, prev: GameMap) {
    placementRevision++;
    const a = next.props ?? [];
    const b = prev.props ?? [];
    if (a.length < b.length || a.some((spec, index) => !PROP_TYPES[spec.prop] && propObjects.has(index))) {
      clearProps();
      buildProps(next);
      return;
    }
    propSpecs = a;
    propsMap = next;
    a.forEach((spec, i) => {
      if (!PROP_TYPES[spec.prop]) return;
      // (a fence or block piece is looked at in any case: a neighbour changing changes its model)
      if (i < b.length && JSON.stringify(spec) === JSON.stringify(b[i]) && !fenceFormOf(spec.prop) &&
          (PROP_TYPES[spec.prop].kind !== "operable" || next.structureKey === prev.structureKey)) return;
      const obj = propObjects.get(i);
      const { key, fencePose } = propBuildInput(next, spec, i, modelInputs);
      // (meanwhile the old one - or, still building, the new one once it's
      // there - stands where the prop is now)
      if (obj) {
        const material = alphaMaterials.get(obj);
        if (material && obj.userData.propKey === key) updatePropAlphaMaterial(material, spec);
        placeProp(obj, spec, obj.userData.propKey === key ? fencePose : undefined);
        refreshStaticPropPlacement(obj);
      }
      if (obj?.userData.propKey !== key) buildProp(next, i);
    });
    syncFloorOpenings();
  }

  // The look of these changed, not the map (an edited type, a texture's new maps): their models built anew, each prop
  // standing as it was until its new one is there. Settles once all of them are, with their indices.
  async function refreshProps(matches: (spec: PropSpec, key: string | undefined) => boolean): Promise<number[]> {
    const changed = propSpecs.flatMap((spec, index) =>
      PROP_TYPES[spec.prop] && matches(spec, propObjects.get(index)?.userData.propKey) ? [index] : []);
    for (const index of changed) propModels.delete(propBuildInput(propsMap, propSpecs[index], index, modelInputs).key);
    if (changed.length) placementRevision++;
    await Promise.all(changed.map(index => buildProp(propsMap, index)));
    return changed;
  }

  // the prop editor's boxes (see propEditState) over each prop of the
  // type it edits, in the prop's own space: its boxes (the picked one
  // yellow) and its whole extent, seen through everything
  const wireMats = {
    part: new THREE.LineBasicMaterial({ color: 0x3fd0ff, depthTest: false, transparent: true, opacity: 0.85 }),
    picked: new THREE.LineBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true }),
    extent: new THREE.LineBasicMaterial({ color: 0x8a8f99, depthTest: false, transparent: true, opacity: 0.5 }),
  };
  function removePropWires(prop: THREE.Object3D) {
    const wires = prop.getObjectByName("propEditWires");
    if (!wires) return;
    prop.remove(wires);
    wires.traverse((obj) => (obj as THREE.LineSegments).geometry?.dispose());
  }
  function refreshPropWires() {
    for (const [index, meshes] of attachmentProps) updateAttachmentVisibility(index, meshes);
    for (const prop of propObjects.values()) {
      alphaMaterials.get(prop)?.dispose();
      removePropWires(prop);
      addCurrentPropWires(prop);
    }
  }
  function addCurrentPropWires(prop: THREE.Object3D) {
    if (!editModeRef.current) return;
    const { name, part } = propEdit.get();
    const type = name ? PROP_TYPES[name] : undefined;
    if (!type || prop.userData.propType !== name) return;
    const lift = (type.kind === "views" || type.kind === "panel" ? (type.elevation ?? 0) : 0) * wallHeight;
    const box = (min: number[], max: number[], mat: THREE.LineBasicMaterial) => {
      const bounds = new THREE.BoxGeometry(max[0] - min[0], (max[1] - min[1]) * wallHeight, max[2] - min[2]);
      const geo = new THREE.EdgesGeometry(bounds);
      bounds.dispose();
      const lines = new THREE.LineSegments(geo, mat);
      lines.position.set((min[0] + max[0]) / 2, ((min[1] + max[1]) / 2) * wallHeight + lift, (min[2] + max[2]) / 2);
      lines.renderOrder = 10;
      return lines;
    };
    const [length, height, depth] = type.size;
    const wires = new THREE.Group();
    wires.name = "propEditWires";
    wires.add(box([-length / 2, 0, -depth / 2], [length / 2, height, depth / 2], wireMats.extent));
    if (type.kind === "views") type.parts.forEach((p, i) => wires.add(box(p.min, p.max, i === part ? wireMats.picked : wireMats.part)));
    prop.add(wires);
    freezeStaticProp(wires, type.kind);
  }
  propWiresRef.current = refreshPropWires;

  function dispose() {
    propsVersion++;
    offOperables();
    attachmentProps.clear();
    if (propWiresRef.current === refreshPropWires) propWiresRef.current = null;
    for (const prop of propObjects.values()) {
      stopOperablePose(prop);
      getPlacedPropShadow(prop)?.legacy?.material.dispose();
      removePropWires(prop);
    }
    for (const mat of Object.values(wireMats)) mat.dispose();
  }

  return {
    propObjects, markedProps, applyProps, refreshProps, setAttachmentPresence, getPlacementRevision: () => placementRevision, dispose,
    setPropFar, getPropSpecs: () => propSpecs,
    plateOffsetAt: plateSupport.offsetAt,
    updatePlateProps: () => plateSupport.updateProps(placementRevision, propObjects, propSpecs, floorY),
  };
}
