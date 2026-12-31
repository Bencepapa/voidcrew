import { createPropModels } from "../render/viewport/propModels";
import { createFloorOpenings } from "../render/viewport/floorOperableGeometry";
import { createOperableFloorSurface } from "../render/viewport/operableFloorSurface";
import { PROP_TYPES, floorOperableTexture, switchSpriteImagesOf } from "../game/props";
import { createPuddleProps } from "../render/viewport/puddleProps";
import { PUDDLE_MASK_PATH, PUDDLE_PROP } from "../game/puddle";
import { createPropScene } from "../render/viewport/propScene";
import { createPropShadowBatch } from "../render/viewport/propShadowBatch";
import { createVegetationImpostors } from "../render/viewport/vegetationImpostors";
import { keepPrograms, keepShaderSources } from "../render/viewport/keepPrograms";
import { sceneWarmupEnabled, warmScene } from "../render/viewport/sceneWarmup";
import { ceilingWarmupMeshes } from "../render/viewport/warmupVariants";
import { startEarlyWarmupCompilation } from "../render/viewport/warmupCompilation";
import { createEarlyTextureWarmup, warmupTextures } from "../render/viewport/warmupTextures";
import { createStaticPropInstances } from "../render/viewport/staticPropInstances";
import { createLootChalk } from "../render/viewport/lootChalk";
import { createTrim } from "../render/viewport/trim";
import { createSightView } from "../render/viewport/sightView";
import { createLiveEdits } from "../render/viewport/liveEdits";
import { createFrameLoop } from "../render/viewport/frameLoop";
import { createActorEffects } from "../render/viewport/actorEffects";
import { createFrameDebug } from "../render/viewport/frameDebug";
import { profBegin, profEnd, profEnabled, profTask } from "../render/viewport/frameProfiler";
import { profileViewportRenderer } from "../render/viewport/frameProfilerRenderer";
import { createLightFixtures, createMapLightState } from "../render/viewport/lightFixtures";
import { createLightPool } from "../render/viewport/lightPool";
import { createActorRendering } from "../render/viewport/actorRendering";
import { createInteractionRaycasts } from "../render/viewport/interactionRaycasts";
import { createCombatAiming } from "../render/viewport/combatAiming";
import { createEditPicking, objectLayer } from "../render/viewport/editPicking";
import type { ViewPicking } from "../render/viewport/externalView";
import { createPointerInput } from "../render/viewport/pointerInput";
import { createSelectionBox } from "../render/viewport/selectionBox";
import { createTopdownControls } from "../render/viewport/topdownControls";
import { observeViewportSize } from "../render/viewport/viewportResize";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { prepareRaycastsGradually } from "../render/bvh";
import { preparePaintedPuffs, type SmokeBody } from "../render/smoke";
import { effectiveViewDistance } from "../render/graphics";
import { effectiveSunBeamMode } from "../render/sunBeamMode";
import { ownAccentUniforms, type AccentUniforms } from "../render/accent";
import { propEdit } from "../editor/propEditState";
import { ITEM_TYPES, isSharedPickupId } from "../game/items";
import { createLightGridUniforms, disposeLightGrid, useLightGrid } from "../render/lightGrid";
import {
bridgeAt,
cellAt,
ceilingHeight,
floorHeight,
ladderBetween
} from "../game/map";
import { MAX_STEP } from "../game/heights";
import { rightOf } from "../game/movement";
import { DIR_VECTOR } from "../game/movement";
import type { DoorSpec, GameMap, Vec2 } from "../game/types";
import { lampColor } from "../game/lights";
import { WORLDS } from "../game/worlds";
import { emitterView } from "../game/emitterStore";
import { onSharedActorsChanged } from "../editor/sharedActors";
import { onTextureTuningSaved, textureTuning } from "../render/textureTuning";
import { changedCells } from "../render/editPreview";
import { gameClock } from "../game/clock";
import { DecalLibrary, fetchDecalManifest } from "../render/decals";
import { renderText, seededRandom } from "../render/pixelFont";
import { TEXTURE_SETS, isTextureSetId, textureFolder } from "../render/textureSets";
import { onSharedTexturesChanged } from "../render/sharedTextureEvents";
import { mapPropsUseTexture, mapUsesTexture, propUsesTexture, wantSharedUrl } from "../editor/textureLibrary";
import { onSharedPropsChanged } from "../editor/sharedProps";
import { doorType, onSharedDoorsChanged } from "../editor/sharedDoorTypes";
import { previewGlass, stagedGlassFinish } from "../game/story/sceneStage";
import { createSceneStageView } from "../render/viewport/sceneStageView";
import type { DoorAnimation } from "../render/viewport/doorAnimation";
import {
onSharedDecalsChanged,
onSharedImagesChanged,
sceneImage,
onSharedPickupsChanged,
} from "../render/sharedImages";
import { gameSound } from "../audio/gameSound";
import { createDoorSoundPlayer, preloadSplitDoorSound, watchDoorSamples, watchSwitchSamples } from "../audio/doorSound";
import { resolveSwitchSounds, switchSoundIds, switchTypeSounds } from "../game/switchSounds";
import { subscribeDoorSounds } from "../game/doorSoundEvents";
import { soundsOn } from "../game/soundOperables";
import type { TextureSetFiles, TextureSetId } from "../render/textureSets";
import { draggedWorldItem } from "./slotDrag";

export { DEFAULT_SETTINGS } from "../render/viewport/settings";
import { SCENE_BUILD_SETTINGS } from "../render/viewport/settings";

import type { ViewportSettings } from "../render/viewport/settings";
import {
LIGHT_PANEL_INTENSITY,
DEFAULT_FLOOR,
type WallKit,
kitMaterials,FLOOR_BASE_DEPTH
} from "../render/viewport/walls";
import {
TEXTURE_CHANGED_EVENT,
EDIT_SETTLE_MS,
SURFACE_GLOW,
DOOR_LABEL_AREA,
DOOR_LABEL_MAX_SCALE,
DOOR_NUMBER_GAP,
LABEL_PAINT,
LABEL_PAINT_DARK
} from "../render/viewport/constants";
import { type SceneCache, cachedGrid, clearSceneCache, moveReliefs, noteSceneFiles, releaseSceneTextures, syncSceneCache } from "../render/viewport/sceneCache";
import { createSceneChanges, kitShape, sameHeights, type SceneChanges } from "../render/viewport/sceneChanges";
import { createSceneRefresh } from "../render/viewport/refreshScene";
import { createRefreshHighlight } from "../render/viewport/refreshHighlight";
import { buildCauses, logRefresh, refreshDebugOn, refreshDone, type BuildInputs, type RefreshCause } from "../render/viewport/refreshLog";
import { RefreshDebugOverlay } from "./RefreshDebugOverlay";
import { fogRange } from "../render/viewport/fog";
import {
SHAFT_LIGHT_COLOR,type CamTarget,
computeTarget
} from "../render/viewport/camera";
import { ITEM_TOPDOWN_GROW } from "../render/viewport/loot";
import { addDirectLightOcclusion, lightObjectMaterials } from "../render/viewport/materials";
import { addReflectionTestSphere } from "../render/viewport/reflectionTestSphere";
import { createPostPipeline } from "../render/viewport/postPipeline";
import { trackViewportMatrixChildren } from "../render/viewport/staticSceneMatrices";
import { createBakeRuntime } from "../render/viewport/bakeRuntime";
import { createSkySurface } from "../render/viewport/skySurface";
import { createVenting } from "../render/viewport/venting";
import { setVacuumAudio } from "../audio/engine";
import { VACUUM_AIR } from "../game/airRooms";
import { createSmokeFire } from "../render/viewport/smokeFire";
import { beamOf } from "../game/beams";
import { createSunBeams } from "../render/sunBeams";
import { effectiveReflectionModes } from "../render/reflectionMode";
import { createItemsLoot } from "../render/viewport/itemsLoot";
import { createEditorMarkers } from "../render/viewport/editorMarkers";
import { createEventMarkers } from "../render/viewport/eventMarkers";
import { createFenceMarkers } from "../render/viewport/fenceMarkers";
import { turnClockwise } from "../render/viewport/pixels";
import type {
ReliefStats,
AimFrame,
AimFocus,
GameViewportProps,
} from "../render/viewport/contracts";
import { createBaseGeometry } from "../render/viewport/baseGeometry";
import { createStructuralSurfaces } from "../render/viewport/structuralSurfaces";
import { createWallBacking, type BackingPanel } from "../render/viewport/wallBacking";
import { createReliefGeometry } from "../render/viewport/reliefGeometry";
import { createStructuralWalls } from "../render/viewport/structuralWalls";
import { createStructuralTiles } from "../render/viewport/structuralTiles";
import { createDoorCells } from "../render/viewport/doorCells";
import { createStructuralDoors } from "../render/viewport/structuralDoors";
import { createStructuralProps } from "../render/viewport/structuralProps";
import { LoadingScreen } from "../render/viewport/LoadingScreen";
import { LoadStatusList } from "../render/viewport/LoadStatusList";
import { waitForSmooth } from "../render/viewport/waitForSmooth";
import { beginLoadTask, createSettledTrigger } from "../loadStatus";
import { useAutoLoadShared } from "../editor/autoSharedPrefs";

export type { TextureSetId, WallProfileId, GeometryViewId, ViewportSettings } from "../render/viewport/settings";
export { FLOOR_BASE_DEPTH } from "../render/viewport/walls";
export { fogRange } from "../render/viewport/fog";
export type {
  ReliefStats,
  AimFrame,
  AimTarget,
  AimFocus,
  EditDragKind,
  EditDrag,
  EditTarget,
  ViewportStats,
} from "../render/viewport/contracts";


export function GameViewport({
  doorPreview,
  map: mapIn,
  pos,
  dir,
  elevation,
  openDoors,
  atmosphere,
  ride,
  transit,
  actors,
  aiming,
  downAt,
  shipAccent,
  aimFrameRef: aimFrameRefProp,
  aimFocusRef: aimFocusRefProp,
  partyCoverRef,
  enemyWindowRayRef,
  partyStrikesRef,
  onTouch,
  onInteraction,
  onEditInteraction,
  interactionUseRef,
  interactionOpen,
  editMode,
  onTopdownExit,
  hiddenLayers,
  lockedLayers,
  editTool,
  onEdit,
  onEditHover,
  areaGhost,
  onEditDrag,
  onEditPaint,
  onEditAdjust,
  selectedLight,
  selectedProp,
  selectedEvent,
  selectedItem,
  selectedSmoke,
  selectedSound,
  previewSound,
  selectedDecal,
  selectedDoor,
  selectedLink,
  selectedActor,
  onReady,
  awaitingSceneAssets,
  freeTick,
  externalView,
  cellReveal,
  noLoot,
  spriteLean = 0,
  actorShadow = PLAIN_ACTOR_SHADOW,
  actorGlow = NO_ACTOR_GLOW,
  peekRef,
  settings,
  onStats,
  lootedProps,
  attachmentPresenceRef,
  actorAttachmentPresenceRef,
  takenItems,
  spills,
}: GameViewportProps) {
  // EXPERIMENT (exp/prop-thinning): ?propThin=half|halfFence|fences|billboards|all drops props for render perf measurement
  const map = useMemo(() => thinProps(mapIn), [mapIn]);
  const atmosphereRef = useRef(atmosphere);
  atmosphereRef.current = atmosphere;
  const lootRef = useRef({ lootedProps, takenItems, spills });
  lootRef.current = { lootedProps, takenItems, spills };
  const attachmentSourceRef = useRef(attachmentPresenceRef);
  attachmentSourceRef.current = attachmentPresenceRef;
  const actorAttachmentSourceRef = useRef(actorAttachmentPresenceRef);
  actorAttachmentSourceRef.current = actorAttachmentPresenceRef;
  const containerRef = useRef<HTMLDivElement>(null);
  // kept from one build of the scene to the next (see SceneCache)
  const cacheRef = useRef<SceneCache>({
    renderer: null,
    antialias: false,
    version: "",
    textures: new Map(),
    decalTextures: new Map(),
    decalManifest: null,
    decalGeometries: new Map(),
    grids: new Map(),
    reliefs: new Map(),
  });
  const actorsRef = useRef(actors ?? []);
  actorsRef.current = actors ?? [];
  const aimingRef = useRef(aiming ?? null);
  aimingRef.current = aiming ?? null;
  const downAtRef = useRef(downAt ?? null);
  downAtRef.current = downAt ?? null;
  const shipAccentRef = useRef(shipAccent ?? null);
  shipAccentRef.current = shipAccent ?? null;
  const ownAimFrameRef = useRef<AimFrame | null>(null);
  const aimFrameRef = aimFrameRefProp ?? ownAimFrameRef;
  const ownAimFocusRef = useRef<AimFocus | null>(null);
  const aimFocusRef = aimFocusRefProp ?? ownAimFocusRef;
  const onStatsRef = useRef(onStats);
  onStatsRef.current = onStats;

  // bumped whenever a file under public/textures changes on disk (dev only),
  // which rebuilds the scene with cache-busted texture URLs - edit a height
  // map in GIMP/Aseprite, save, and the walls update in place
  const [textureVersion, setTextureVersion] = useState(0);
  useEffect(() => {
    const hot = import.meta.hot;
    if (!hot) return;
    const onChange = () => { localVersionRef.current++; rebuildNow([{ kind: "files" }]); };
    hot.on(TEXTURE_CHANGED_EVENT, onChange);
    return () => hot.off(TEXTURE_CHANGED_EVENT, onChange);
  }, []);
  // a saved per-texture tuning (Asset Manager): the relief meshes rebuilt
  useEffect(() => onTextureTuningSaved(() => rebuildNow([{ kind: "tuning" }])), []);
  useEffect(() => onSharedDoorsChanged(ids => {
    if (latestMapRef.current.doors?.some(spec => spec.type && ids.has(spec.type))) refreshSoon("doors", ids);
  }), []);
  useEffect(() => onSharedActorsChanged((_ids, revised) => {
    if (latestMapRef.current.actors?.some(spec => revised.has(spec.actor))) refreshSoon("actors", revised);
  }), []);
  useEffect(() => onSharedPropsChanged(ids => {
    if (latestMapRef.current.props?.some(spec => ids.has(spec.prop))) refreshSoon("props", ids);
  }), []);
  useEffect(() => {
    const read = () => new Map(latestMapRef.current.props?.flatMap(spec => {
      const texture = floorOperableTexture(spec);
      const ids = switchSpriteImagesOf(spec);
      if (texture && !isTextureSetId(texture)) ids.push(texture);
      return ids.map(id => [id, sceneImage(id)?.url] as const);
    }));
    let urls = read();
    return onSharedImagesChanged(() => {
      const next = read();
      const changed = new Set([...next].filter(([id, url]) => urls.get(id) !== url).map(([id]) => id));
      if (changed.size) refreshSoon("props", (latestMapRef.current.props ?? []).filter(spec =>
        changed.has(floorOperableTexture(spec) ?? "") || switchSpriteImagesOf(spec).some(id => changed.has(id))).map(spec => spec.prop));
      urls = next;
    });
  }, []);
  useEffect(() => onSharedPickupsChanged(ids => {
    const current = latestMapRef.current;
    if (current.items?.some(item => ids.has(item.item)) ||
        current.props?.some(prop => prop.loot?.some(item => ids.has(item.item)))) {
      refreshSoon("items", ids);
    }
  }), []);
  const activeTextureKits = useRef(new Set<string>());
  // A texture whose files changed (a draft's map uploaded or removed, a publish, the store listed again): the scene
  // is built from the texture table once, so it would keep showing the old (often flat) maps; rebuilt when the edits settle
  useEffect(() => {
    const off = onSharedTexturesChanged((files, looks) => {
      // (a map that uses none of them keeps its scene: a full rebuild blanks the view for seconds)
      const current = latestMapRef.current;
      // (walls, floors and ceilings read their normal strength and shine every frame; a prop's sprite has them built in)
      const ids = [...files, ...looks.filter(id => !activeTextureKits.current.has(id) || mapPropsUseTexture(current, id))];
      const used = ids.filter(id => activeTextureKits.current.has(id) || mapUsesTexture(current, id) || current.doors?.some(spec => {
        const type = doorType(spec.type);
        return type?.leaf === id || type?.frame === id;
      }));
      if (!used.length) return;
      refreshSoon("textures", used);
    });
    return off;
  }, []);
  // the prop editor (see propEditState): its boxes drawn over the edited
  // type's props at once; the props rebuilt once its edits settle
  const propWiresRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    let version = propEdit.get().version;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = propEdit.subscribe(() => {
      propWiresRef.current?.();
      if (propEdit.get().version === version) return;
      version = propEdit.get().version;
      const { name } = propEdit.get();
      if (name) sceneChanges.current.add("props", [name]);
      else sceneChanges.current.addWhole({ kind: "prop" });
      clearTimeout(timer);
      timer = setTimeout(profTask("propEditRefresh", applySceneChanges), 600);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);
  // continuously-updated "where the camera actually is right now", read and
  // written every animation frame, whether mid-transition or settled
  const liveRef = useRef<CamTarget>(computeTarget(pos, dir, elevation));
  // `climb`: the move goes up or down a ladder; `jumpSide`: it's a jump off
  // a bridge, stepping off to that side
  const animRef = useRef<{
    from: CamTarget;
    to: CamTarget;
    start: number;
    climb?: boolean;
    jumpSide?: Vec2;
  } | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const peekRefRef = useRef(peekRef);
  peekRefRef.current = peekRef;
  const rideRef = useRef(ride);
  rideRef.current = ride;
  const transitRef = useRef(transit ?? null);
  transitRef.current = transit ?? null;
  // the black sheet of a transit over the view (see renderFrame): its element and how black it is
  const fadeRef = useRef<HTMLDivElement>(null);
  const fadeLevelRef = useRef(0);
  const onTouchRef = useRef(onTouch);
  onTouchRef.current = onTouch;
  const interactionCallbacks = useRef({ onInteraction, onEditInteraction, interactionOpen });
  interactionCallbacks.current = { onInteraction, onEditInteraction, interactionOpen };
  const hiddenLayersRef = useRef<ReadonlySet<string>>(hiddenLayers ?? new Set());
  hiddenLayersRef.current = hiddenLayers ?? hiddenLayersRef.current;
  const lockedLayersRef = useRef<ReadonlySet<string>>(lockedLayers ?? new Set());
  lockedLayersRef.current = lockedLayers ?? lockedLayersRef.current;
  const onTopdownExitRef = useRef(onTopdownExit);
  onTopdownExitRef.current = onTopdownExit;
  const editModeRef = useRef(!!editMode);
  editModeRef.current = !!editMode;
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const selectedLightRef = useRef(selectedLight ?? null);
  selectedLightRef.current = selectedLight ?? null;
  const selectedEventRef = useRef(selectedEvent ?? null);
  selectedEventRef.current = selectedEvent ?? null;
  const selectedPropRef = useRef(selectedProp ?? null);
  selectedPropRef.current = selectedProp ?? null;
  const selectedItemRef = useRef(selectedItem ?? null);
  selectedItemRef.current = selectedItem ?? null;
  const selectedSmokeRef = useRef(selectedSmoke ?? null);
  selectedSmokeRef.current = selectedSmoke ?? null;
  const selectedSoundRef = useRef(selectedSound ?? null);
  selectedSoundRef.current = selectedSound ?? null;
  const selectedDecalRef = useRef(selectedDecal ?? null);
  selectedDecalRef.current = selectedDecal ?? null;
  const selectedDoorRef = useRef(selectedDoor ?? null);
  selectedDoorRef.current = selectedDoor ?? null;
  const selectedLinkRef = useRef(selectedLink ?? null);
  selectedLinkRef.current = selectedLink ?? null;
  const selectedActorRef = useRef(selectedActor ?? null);
  selectedActorRef.current = selectedActor ?? null;
  const editToolRef = useRef(editTool ?? "dig");
  editToolRef.current = editTool ?? "dig";
  const onEditHoverRef = useRef(onEditHover);
  onEditHoverRef.current = onEditHover;
  const areaGhostRef = useRef(areaGhost);
  areaGhostRef.current = areaGhost;
  const onEditDragRef = useRef(onEditDrag);
  onEditDragRef.current = onEditDrag;
  const onEditPaintRef = useRef(onEditPaint);
  onEditPaintRef.current = onEditPaint;
  const onEditAdjustRef = useRef(onEditAdjust);
  onEditAdjustRef.current = onEditAdjust;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  // the loading screen, up while a new map's scene is built; the map last
  // shown (a rebuild of the same map - a settings change - skips it)
  const [loading, setLoading] = useState<{ title: string; progress: number } | null>({ title: map.name, progress: 0 });
  const shownMapRef = useRef<string | null>(null);
  // An editor or dev session gets into the game as soon as it is built, with
  // the status of what is still loading; a player waits behind the loading
  // screen until it runs smoothly (?release=1 shows that to an editor too)
  const autoShared = useAutoLoadShared();
  const authoring = (autoShared || !!editMode || import.meta.env.DEV) && !/[?&]release=1\b/.test(location.search);
  const [revealedMap, setRevealedMap] = useState<string | null>(null);
  const held = !authoring && revealedMap !== map.id;
  useEffect(() => {
    if (loading) return;
    if (authoring) setRevealedMap(map.id);
    else if (revealedMap !== map.id) return waitForSmooth(() => setRevealedMap(map.id));
  }, [loading, authoring, revealedMap, map.id]);
  // shared content arriving: taken over once it has all come in - in place where the scene can (see refreshScene.ts),
  // else by one rebuild
  const sceneChanges = useRef(createSceneChanges());
  const refreshSceneRef = useRef<((changes: SceneChanges) => Promise<RefreshCause | null>) | null>(null);
  // why the next build was asked for (see refreshLog.ts), and what the last one was made from
  const rebuildCauses = useRef<RefreshCause[]>([]);
  const builtFrom = useRef<BuildInputs>(undefined);
  const rebuildNow = (causes: readonly RefreshCause[]) => {
    rebuildCauses.current.push(...causes);
    setTextureVersion((v) => v + 1);
  };
  const applySceneChanges = async () => {
    const { changes, whole } = sceneChanges.current.take();
    if (whole.length) return rebuildNow(whole);
    const refresh = refreshSceneRef.current;
    const why = refresh ? await refresh(changes) : { kind: "loading" as const };
    if (why) rebuildNow([why]);
  };
  const [sharedRebuild] = useState(() => createSettledTrigger(profTask("sharedRefresh", applySceneChanges)));
  const refreshSoon = (kind: keyof SceneChanges, ids: Iterable<string>) => {
    sceneChanges.current.add(kind, ids);
    sharedRebuild.trigger();
  };
  const rebuildSoon = (cause: RefreshCause) => {
    sceneChanges.current.addWhole(cause);
    sharedRebuild.trigger();
  };
  useEffect(() => () => { sharedRebuild.cancel(); }, [sharedRebuild]);
  const waitedForSceneAssets = useRef(false);
  // (only a changed local file needs a new address; see `bust`)
  const localVersionRef = useRef(0);
  // a new map (a lift ride's arrival) places the camera outright
  const cameraMapRef = useRef(map);

  // a layout effect: it has to take effect before the next frame is drawn,
  // or that frame would show the old facing (see pendingTurn below)
  useLayoutEffect(() => {
    const peek = peekRefRef.current?.current;
    if (peek?.pendingTurn) {
      // a released peek turned into this turn: jump the facing and take the
      // same 90 degrees off the peek in one step, so the view doesn't move
      // at all here - it just carries on easing to center from the released
      // angle instead of swinging through the whole turn again
      peek.offset -= (peek.pendingTurn * Math.PI) / 2;
      peek.pendingTurn = 0;
      animRef.current = null;
      liveRef.current = computeTarget(pos, dir, elevation);
      return;
    }
    if (cameraMapRef.current !== map) {
      // arrived on another map: no glide from wherever the old one had us
      cameraMapRef.current = map;
      animRef.current = null;
      liveRef.current = computeTarget(pos, dir, elevation);
      return;
    }
    const from = { ...liveRef.current };
    const to = computeTarget(pos, dir, elevation);
    const fromCell = { x: Math.round(from.x), y: Math.round(from.z) };
    const sameCell = fromCell.x === pos.x && fromCell.y === pos.y;
    const climb = Math.abs(to.y - from.y) > MAX_STEP + 1e-6 && !!ladderBetween(map, fromCell, pos);
    // down off a bridge in the same cell: step off its side - to the right
    // when facing along it, else straight ahead
    const bridge = bridgeAt(map, pos.x, pos.y);
    let jumpSide: Vec2 | undefined;
    if (sameCell && bridge && from.y - to.y > MAX_STEP + 1e-6) {
      const alongBridge = (bridge.axis === "NS") === (dir === "N" || dir === "S");
      jumpSide = DIR_VECTOR[alongBridge ? rightOf(dir) : dir];
    }
    animRef.current = { from, to, start: performance.now(), climb, jumpSide };
  }, [pos, dir, elevation, map]);

  const freeTickRef = useRef(freeTick);
  freeTickRef.current = freeTick;
  const externalViewRef = useRef(externalView);
  externalViewRef.current = externalView;
  const cellRevealRef = useRef(cellReveal);
  cellRevealRef.current = cellReveal;
  const spriteLeanRef = useRef(spriteLean);
  spriteLeanRef.current = spriteLean;
  const actorShadowRef = useRef(actorShadow);
  actorShadowRef.current = actorShadow;
  const actorGlowRef = useRef(actorGlow);
  actorGlowRef.current = actorGlow;
  const attachExternalViewRef = useRef<((view: typeof externalView) => void) | null>(null);
  const freeMode = !!freeTick;
  // back to grid movement: glide from wherever free movement left the camera
  // onto the current cell and facing
  useEffect(() => {
    if (freeMode) return;
    animRef.current = { from: { ...liveRef.current }, to: computeTarget(pos, dir, elevation), start: performance.now() };
    // only on the mode switch - pos/dir changes are handled above
  }, [freeMode]);

  // door panels (the sliding part) by door cell key ("x,y"); userData holds
  // `open` and its `openPos`/`closedPos`
  const doorPanelsRef = useRef(new Map<string, THREE.Object3D[]>());
  const doorAnimsRef = useRef(new Map<string, DoorAnimation>());
  const openDoorsRef = useRef(openDoors);
  openDoorsRef.current = openDoors;

  // slide every panel whose open state changed (opened, or a lift door
  // shutting) towards its new position
  useEffect(() => {
    for (const [key, panels] of doorPanelsRef.current) {
      const open = openDoors.has(key);
      if (panels[0].userData.open === open) continue;
      const leaves = panels.map(panel => {
        panel.userData.open = open;
        return { panel, from: panel.position.clone(), fromYaw: panel.rotation.y, fromScale: panel.scale.x };
      });
      doorAnimsRef.current.set(key, { leaves, start: gameClock.now() });
    }
  }, [openDoors]);

  // The map the scene is built from. A new version of it that differs only
  // in its lights, smoke or robots (the editor's tools for them) keeps the
  // scene: those are redone in place instead of rebuilding every wall.
  // While editing, a change to the cells (a dig, a fill, heights, textures) doesn't
  // rebuild it at once: the scene shows a quick flat preview of them (see
  // applyStructure) and is rebuilt after EDIT_SETTLE_MS without another
  // structural edit (`settleTick`).
  const sceneMapRef = useRef(map);
  const [settleTick, setSettleTick] = useState(0);
  const settledTickRef = useRef(0);
  const previewableRef = useRef<{ map: GameMap; ok: boolean }>({ map, ok: false });
  if (sceneMapRef.current.id !== map.id || !map.structureKey || sceneMapRef.current.structureKey !== map.structureKey || settledTickRef.current !== settleTick) {
    let quick = false;
    if (editMode && settledTickRef.current === settleTick && sceneMapRef.current.id === map.id && map.structureKey) {
      // (worked out once for each new map)
      if (previewableRef.current.map !== map) previewableRef.current = { map, ok: changedCells(sceneMapRef.current, map) !== null };
      quick = previewableRef.current.ok;
    }
    if (!quick) {
      sceneMapRef.current = map;
      settledTickRef.current = settleTick;
    }
  }
  const sceneMap = sceneMapRef.current;
  useEffect(() => {
    if (!editMode || map.structureKey === sceneMap.structureKey) return;
    const timer = setTimeout(profTask("editSettle", () => setSettleTick((n) => n + 1)), EDIT_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [map, sceneMap, editMode]);
  const applyLightsRef = useRef<((next: GameMap) => void) | null>(null);
  // the top-down view (see the scene effect's `topdown`): on or off, and a way to switch it
  const [topdownOn, setTopdownOn] = useState(false);
  const topdownToggleRef = useRef<((on?: boolean) => void) | null>(null);
  // (kept here, not in the scene effect: a rebuild after an edit keeps the view where it was)
  const topdownRef = useRef({ on: false, x: 0, z: 0, h: 9, tilt: Math.PI / 2, yaw: 0, fresh: false });
  const editHoverRef = useRef<THREE.Vector2 | null>(null);
  const rebakeRef = useRef<(() => void) | null>(null);
  const reflectionDensity = effectiveReflectionModes({}, false, settings).probe
    ? settings.probeReflectionDensity : undefined;
  useEffect(() => rebakeRef.current?.(), [
    settings.lightGridDensity, settings.lightBounce, reflectionDensity,
    settings.skyLightIntensity, settings.skyDomeIntensity, settings.skyLightAzimuth, settings.skyLightElevation, settings.skyLightColor,
  ]);
  // the map as it is now (lights included - the scene's may be older)
  const latestMapRef = useRef(map);
  latestMapRef.current = map;
  // the lightning directions are baked into the sky mask (see skyBake.ts): changed, baked again, as the sun is
  const lightningDirections = JSON.stringify(map.lightning?.directions ?? null);
  const lightningBakedRef = useRef({ id: map.id, directions: lightningDirections });
  useEffect(() => {
    const was = lightningBakedRef.current;
    lightningBakedRef.current = { id: map.id, directions: lightningDirections };
    // (another map's own bake is the scene's, made when it is built)
    if (was.id === map.id && was.directions !== lightningDirections) rebakeRef.current?.();
  }, [map.id, lightningDirections]);
  useEffect(() => {
    if (map !== sceneMap) applyLightsRef.current?.(map);
  }, [map, sceneMap]);

  // The map's sound emitters (see audio/soundSystem.ts): the game plays them; the editor is silent but for the
  // preview. A sound is heard, not built, so a change to them never touches the scene - the audio system takes it in
  // place. (The little viewport that previews a door does not speak for the game.)
  const soundWallHeight = settings.wallHeight;
  const soundBlocked = (x: number, y: number) => {
    const cell = cellAt(latestMapRef.current, x, y);
    return cell === "wall" || (cell === "door" && !openDoorsRef.current.has(`${x},${y}`));
  };
  useEffect(() => {
    const doors = map.doors;
    if (doorPreview || !doors?.length) return;
    let stop = watchDoorSamples(doors, doorType);
    const off = onSharedDoorsChanged(() => { stop(); stop = watchDoorSamples(doors, doorType); });
    return () => { off(); stop(); };
  }, [map.doors, doorPreview, textureVersion]);
  useEffect(() => {
    if (doorPreview || !map.props?.length) return;
    return watchSwitchSamples(() => (map.props ?? []).flatMap(spec => switchSoundIds(resolveSwitchSounds(spec.operable?.sounds, switchTypeSounds(PROP_TYPES[spec.prop])))));
  }, [map.props, doorPreview, textureVersion]);
  useEffect(() => {
    if (doorPreview) return;
    gameSound.setScene({
      sounds: map.sounds ?? [],
      // a wall, the map's edge or a shut door stops sound
      blocked: soundBlocked,
      floorHeight: (x, y) => floorHeight(map, x, y),
      wallHeight: soundWallHeight,
      // (a lever, button or plate can switch a sound on or off: see game/soundOperables.ts)
      isOn: soundsOn(map),
    });
  }, [map, soundWallHeight, doorPreview]);
  useEffect(() => (doorPreview ? undefined : emitterView.subscribe(() => gameSound.invalidate())), [doorPreview]);
  useEffect(() => {
    if (!doorPreview) gameSound.invalidate();
  }, [openDoors, doorPreview]);
  useEffect(() => {
    if (doorPreview) return;
    gameSound.setEditing(!!editMode);
    gameSound.setPreview(editMode ? previewSound ?? null : null);
  }, [editMode, previewSound, doorPreview]);
  // (the viewport goes: its sounds stop)
  useEffect(
    () => () => {
      if (!doorPreview) gameSound.setScene(null);
    },
    [doorPreview],
  );

  useEffect(() => {
    if (awaitingSceneAssets) {
      if (!waitedForSceneAssets.current) setLoading({ title: map.name, progress: 0 });
      waitedForSceneAssets.current = true;
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    const waited = waitedForSceneAssets.current;
    waitedForSceneAssets.current = false;
    // The new scene already includes registry changes made during the wait.
    if (waited) {
      sharedRebuild.cancel();
      sceneChanges.current.take();
    }
    const textureKits = new Set<string>();
    activeTextureKits.current = textureKits;

    let disposed = false;
    const buildStart = performance.now();
    const inputs: BuildInputs = { mapId: map.id, map: sceneMap, refresh: textureVersion,
      settings: Object.fromEntries(SCENE_BUILD_SETTINGS.map(key => [key, settings[key]])) };
    const logged = doorPreview ? 0 : logRefresh(true, buildCauses(builtFrom.current, inputs, rebuildCauses.current));
    builtFrom.current = inputs;
    rebuildCauses.current = [];
    // Where the build's time goes (shown in the console when the scene is ready - always with
    // ?profile in the address, else in dev; and in window.__voidcrewBuild): totals by kind of
    // work, and when the textures and the builds were all in.
    const phases: Record<string, { ms: number; n: number }> = {};
    const tick = (name: string, since: number, end = performance.now()) => {
      const p = (phases[name] ??= { ms: 0, n: 0 });
      p.ms += Math.max(0, end - since);
      p.n++;
    };
    const milestones: Record<string, number> = {};

    const scene = new THREE.Scene();
    const fogStart = fogRange(effectiveViewDistance(settings), settings.fogStart, settings.fogEnd);
    const fog = new THREE.Fog(settings.fogColor, fogStart.near, fogStart.far);
    scene.fog = fog;
    // what's past the far plane (nothing drawn) is the fog's colour too
    const fogBackground = new THREE.Color(settings.fogColor);
    scene.background = fogBackground;

    // anything past the fog's end renders the fog's colour anyway, so the far plane
    // sits just beyond it and frustum culling skips those walls entirely
    // (a big saving with relief walls' thousands of triangles each)
    const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.05, effectiveViewDistance(settings) + 0.5);

    const cache = cacheRef.current;
    // (antialiasing is the drawing buffer's, chosen when the context is
    // made: the setting changed, the old renderer goes - its compiled
    // shaders and uploads with it; the cached textures and geometry are
    // uploaded again to the new one as they're drawn)
    const antialias = settings.antialias > 0;
    if (cache.renderer && cache.antialias !== antialias) {
      cache.renderer.dispose();
      cache.renderer.forceContextLoss();
      cache.renderer = null;
    }
    cache.antialias = antialias;
    const renderer = cache.renderer ?? (cache.renderer = new THREE.WebGLRenderer({ antialias }));
    if (profEnabled) profileViewportRenderer(renderer);
    // phones (touch screens) render at most 1.5 device pixels per CSS pixel:
    // their 3x screens cost 4x the pixels of 1.5x, for no pixel-art detail
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatioCap));
    renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0x445566, settings.ambientIntensity);
    scene.add(ambient);
    const pointLight = new THREE.PointLight(settings.headlampColor, settings.pointLightIntensity, 8, 2);
    scene.add(pointLight);
    // a lift ride's shaft lights: sweeping past the outside of the cabin
    // (lights shine through walls here - that's what makes it read as
    // light leaking in around the door as the cabin moves)
    const shaftLight = new THREE.PointLight(SHAFT_LIGHT_COLOR, 0, 2.2, 2);
    scene.add(shaftLight);

    const bust = localVersionRef.current ? `?v=${localVersionRef.current}` : "";
    // (a draft texture's or an Auto map's blob: URL can't take a query string; those change their URL instead.
    // A remote (shared store) URL is a revision folder `.../rN/...` that never changes, so it never gets one either:
    // a `?v=` would only force a re-download of every shared file on each bump, see concept/supabase-egress-audit.md)
    const busted = (url: string) => {
      // (a shared texture the scene resolves is in use: its Auto maps are made now, not for the whole store)
      wantSharedUrl(url);
      return /^(blob|data):/.test(url) || (/^https?:\/\//i.test(url) && !url.startsWith(window.location.origin)) ? url : url + bust;
    };
    syncSceneCache(cache, String(localVersionRef.current), textureVersion, TEXTURE_SETS);
    if (shownMapRef.current !== null && shownMapRef.current !== map.id) releaseSceneTextures(cache);
    // a texture loaded once (see SceneCache); `onLoad` runs once it's in -
    // straight away if it already is
    const kitTexture = (url: string, onLoad?: (tex: THREE.Texture) => void) => {
      let tex = cache.textures.get(url);
      if (!tex) {
        tex = loader.load(url, onLoad);
        cache.textures.set(url, tex);
      } else if (onLoad && tex.image) onLoad(tex);
      return tex;
    };

    // Loading: every texture goes through `manager`, every geometry build
    // and decal batch through track(). Once both are idle the shaders are
    // compiled and the scene is shown - behind the loading screen until then
    // on a new map, so walls never pop in piece by piece.
    const manager = new THREE.LoadingManager();
    const loader = new THREE.TextureLoader(manager);
    let texturesLoaded = 0;
    let texturesTotal = 0;
    let buildsPending = 0;
    let buildsTotal = 0;
    let ready = false;
    let warming = false;
    let earlyCompilation: ReturnType<typeof startEarlyWarmupCompilation> | undefined;
    let earlyUploads: ReturnType<typeof createEarlyTextureWarmup> | undefined;
    let stopRaycastPrep: (() => void) | null = null;
    // loads that start only once the scene is shown (so they do not take the loading's connections)
    const afterReady: (() => void)[] = [];
    const newMap = waited || shownMapRef.current !== map.id;
    const warmup = newMap && !doorPreview && sceneWarmupEnabled();
    if (newMap && !doorPreview) delete window.__voidcrewWarmup;
    if (newMap) setLoading({ title: map.name, progress: 0 });
    const buildTask = beginLoadTask("build", "load.build");
    const checkReady = () => {
      if (disposed || ready || warming) return;
      const progress = (texturesLoaded + buildsTotal - buildsPending) / Math.max(1, texturesTotal + buildsTotal);
      if (newMap) setLoading({ title: map.name, progress });
      buildTask.update("load.progress", { textures: texturesLoaded, texturesTotal, builds: buildsTotal - buildsPending, buildsTotal });
      if (texturesTotal > 0 && texturesLoaded >= texturesTotal) milestones["textures loaded"] ??= performance.now() - buildStart;
      if (buildsTotal > 0 && buildsPending === 0) milestones["geometry builds done"] ??= performance.now() - buildStart;
      if (buildsPending > 0 || texturesLoaded < texturesTotal) return;
      // let the builds' own .then()s (placing the meshes) run first
      setTimeout(async () => {
        if (disposed || ready || warming || buildsPending > 0 || texturesLoaded < texturesTotal) return;
        if (warmup) {
          // Instantiate even out-of-sight actors before waiting for their sheets.
          const { x, z } = liveRef.current;
          updateActors(x, z);
          if (buildsPending > 0 || texturesLoaded < texturesTotal) return;
        }
        lightObjectMaterials(group, lightGrid);
        const compileFrom = performance.now();
        if (warmup) {
          warming = true;
          buildTask.update("load.warmup");
          try {
            const s = settingsRef.current;
            applyMaterialViews(s);
            profTask("warmupCullBounds", sightView.prepareCullBounds)();
            propShadowBatch.prepareWarmup();
            vegetationImpostors?.prepareWarmup();
            const report = await warmScene({
              renderer, scene, camera, detachedProps: propObjects.values(),
              variants: [
                ...ceilingWarmupMeshes(ceilingTiles, mapLightState.litCells),
                ...(!editModeRef.current && s.geometryView === "textured" && !s.backingInspect
                  ? propInstances?.warmupMeshes() ?? [] : []),
              ],
              outputs: postPipeline.warmupOutputs(puddles.needsLinearWarmup(
                latestMapRef.current, s, facingSurfaces, propObjects,
              )),
              earlyCompilation: earlyCompilation?.finish(),
              earlyUploads: earlyUploads?.finish(),
              extraTextures: paintedPuffs ? [paintedPuffs] : [],
              isDisposed: () => disposed,
              prepareAtlases: vegetationImpostors?.warmAtlases,
              draw: profTask("warmupInitialDraw", frameLoop.renderWarmupFrame),
            });
            if (!disposed) window.__voidcrewWarmup = report;
          } catch (error) {
            if (!disposed) console.warn("[voidcrew] scene warmup failed", error);
          } finally {
            warming = false;
          }
          tick("GPU warmup", compileFrom);
          if (disposed) return;
          if (buildsPending > 0 || texturesLoaded < texturesTotal) {
            checkReady();
            return;
          }
        } else {
          profTask("sceneReady", () => renderer.compile(scene, camera))();
          tick("shader compile", compileFrom);
        }
        ready = true;
        // (the raycast hierarchies: built a little at a time once the deck is shown, not before it -
        // they were a tenth to a sixth of the load)
        stopRaycastPrep = prepareRaycastsGradually(group);
        // how long the build took (ms), and where it went, e.g. after a map edit
        const total = performance.now() - buildStart;
        refreshDone(logged, total);
        const report = {
          total,
          // (since the page began: when this scene's build started, and when it was ready - the time before it is loading the app itself)
          startedAt: Math.round(buildStart),
          readyAt: Math.round(performance.now()),
          newMap,
          milestones: Object.fromEntries(Object.entries(milestones).map(([k, v]) => [k, Math.round(v)])),
          phases: Object.fromEntries(Object.entries(phases).map(([k, v]) => [k, { ms: Math.round(v.ms), n: v.n }])),
        };
        Object.assign(window, { __voidcrewBuild: report });
        if (!doorPreview && (import.meta.env.DEV || /[?&]profile\b/.test(location.search))) {
          console.info(`[voidcrew] scene ready in ${Math.round(total)} ms (${newMap ? "new map" : "rebuild"}); build started at ${report.startedAt} ms, ready at ${report.readyAt} ms since the page began`, report.milestones);
          console.table(report.phases);
        }
        shownMapRef.current = map.id;
        setLoading(null);
        buildTask.end();
        for (const start of afterReady.splice(0)) start();
        onReadyRef.current?.(map.id);
      }, 0);
    };
    manager.onStart = manager.onProgress = (_url, loaded, total) => {
      texturesLoaded = loaded;
      texturesTotal = total;
      earlyUploads?.schedule();
      checkReady();
    };
    manager.onLoad = checkReady;
    const paintedPuffs = warmup ? preparePaintedPuffs(loader) : undefined;
    function track<T>(work: Promise<T> | (() => Promise<T>)): Promise<T> {
      const promise = typeof work === "function" ? work() : work;
      buildsPending++;
      buildsTotal++;
      promise.finally(() => {
        buildsPending--;
        checkReady();
      }).catch(() => {});
      return promise;
    }
    const isRelief = settings.wallProfile === "relief";
    const wallHeight = settings.wallHeight;
    const cavity = { value: settings.aoDirect };

    // `displace`: whether flat/beveled geometry gets the depth map as
    // displacement - not for floors, whose single quad would only tilt
    // `setId`: a TEXTURE_SETS entry, or (for props) any folder under
    // public/textures/ with the usual diffuse, normal and depth maps
    // (`accent`: its materials take the ship's livery - the deck's own
    // surfaces do, props don't)
    // the texture sets with an accent of their own (see TextureSetFiles.accent)
    const ownAccents: { hue: number; range: number; uniforms: AccentUniforms }[] = [];
    // The maps the debug normal / depth views draw, by material: the 2D
    // sprites' (marked below, their strength and shine kept in userData -
    // clones copy those) and the wall kits'. A material without a depth map
    // shows mid-grey in the depth view.
    const viewMaps = new WeakMap<THREE.Material, { normal?: THREE.Texture; depth?: THREE.Texture }>();
    function markSprite(mat: THREE.MeshStandardMaterial, normalStrength: number, normalMap?: THREE.Texture, depth?: THREE.Texture) {
      mat.userData.sprite = true;
      mat.userData.normalBase = normalStrength;
      mat.userData.metalBase = mat.metalness;
      viewMaps.set(mat, { normal: normalMap, depth });
    }
    function createWallKit(setId: string, displace = true, accent = true, paths?: TextureSetFiles): WallKit {
      textureKits.add(setId);
      paths ??= isTextureSetId(setId) ? TEXTURE_SETS[setId] : textureFolder(setId);
      const diffuse = kitTexture(busted(paths.diffuse));
      const normalMap = kitTexture(busted(paths.normal));
      const depthMap = kitTexture(busted(paths.depth));
      diffuse.colorSpace = THREE.SRGBColorSpace;
      if (paths.pixelArt) {
        // crisp texels up close instead of bilinear blur; minification keeps
        // mipmaps so distant walls don't shimmer
        diffuse.magFilter = THREE.NearestFilter;
        normalMap.magFilter = THREE.NearestFilter;
      }
      // (the lighter graphics settings go without: a texture read and the
      // tangent frame worked out per pixel - see Graphics.normalMaps)
      const surfaceNormals = settings.normalMaps > 0 ? normalMap : null;
      const wallMat = new THREE.MeshStandardMaterial({
        map: diffuse,
        alphaTest: textureTuning(setId)?.skyBehind ? 0.5 : 0,
        normalMap: surfaceNormals,
        // relief walls already carry the depth as real geometry
        displacementMap: isRelief || !displace || !settings.displacementScale ? null : depthMap,
        displacementScale: settings.displacementScale,
        roughness: settings.roughness,
        metalness: settings.metalness,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        map: diffuse,
        roughness: settings.roughness,
        metalness: settings.metalness,
      });
      addDirectLightOcclusion(wallMat, cavity);
      addDirectLightOcclusion(sideMat, cavity);
      const textures = [diffuse, normalMap, depthMap];
      // the set's glow map, if it has one: always shining
      if (paths.glow) {
        const glowMap = kitTexture(busted(paths.glow));
        glowMap.colorSpace = THREE.SRGBColorSpace;
        if (paths.pixelArt) glowMap.magFilter = THREE.NearestFilter;
        wallMat.emissiveMap = glowMap;
        wallMat.emissive.setHex(0xffffff);
        wallMat.emissiveIntensity = SURFACE_GLOW;
        wallMat.userData.glow = true;
        textures.push(glowMap);
      }

      // the set's surface map, if it has one: its own shine per texel (the
      // viewer's roughness and metalness don't touch it)
      const surfaceMap = paths.surface ? kitTexture(busted(paths.surface)) : null;
      if (surfaceMap) {
        if (paths.pixelArt) surfaceMap.magFilter = THREE.NearestFilter;
        textures.push(surfaceMap);
      }

      let litMat: THREE.MeshStandardMaterial | undefined;
      if (paths.emissive) {
        const emissiveMap = kitTexture(busted(paths.emissive));
        if (paths.pixelArt) emissiveMap.magFilter = THREE.NearestFilter;
        textures.push(emissiveMap);
        litMat = new THREE.MeshStandardMaterial({
          map: diffuse,
          alphaTest: wallMat.alphaTest,
          normalMap: surfaceNormals,
          roughness: settings.roughness,
          metalness: settings.metalness,
          emissive: lampColor(map),
          emissiveMap,
          emissiveIntensity: LIGHT_PANEL_INTENSITY,
        });
        addDirectLightOcclusion(litMat, cavity);
      }

      const accentUniforms = accent && paths.accent ? ownAccentUniforms() : undefined;
      if (accentUniforms) ownAccents.push({ hue: paths.accent!.hue, range: paths.accent!.range ?? 30, uniforms: accentUniforms });
      for (const mat of [wallMat, sideMat, litMat]) {
        if (!mat) continue;
        viewMaps.set(mat, { normal: normalMap, depth: depthMap });
        mat.userData.roomReflectionTexture = setId;
        mat.userData.accent = accent;
        if (accentUniforms) mat.userData.accentUniforms = accentUniforms;
        if (surfaceMap) {
          mat.roughnessMap = mat.metalnessMap = surfaceMap;
          mat.roughness = mat.metalness = 1;
          mat.userData.surface = true;
        }
      }
      // (a lamp's panel shines in its lamp's own colour: its trim takes the
      // livery, its light doesn't)
      if (litMat) litMat.userData.accentGlow = false;
      return { id: setId, depthUrl: busted(paths.depth), shape: kitShape(paths, textureTuning(setId)), grateLevels: paths.grateLevels, smooth: paths.smooth, wallMat, sideMat, litMat, textures, slots: [] };
    }

    // most walls use the main texture set; a stable, position-based share of
    // them gets the accent set for variety
    // (a deck with its own wall set uses just that - its look is uniform)
    const deckWall = isTextureSetId(map.textures?.wall) ? map.textures.wall : undefined;
    const primarySet = deckWall ?? settings.textureSet;
    const primaryKit = createWallKit(primarySet);
    // (the map's own accent set, if it names one - else, for a deck without a wall
    // set of its own, the viewer's)
    const accentSet: string = isTextureSetId(map.textures?.accent) ? map.textures.accent : !deckWall ? settings.accentTextureSet : "none";
    const accentKit =
      accentSet !== "none" && accentSet !== "sky" && accentSet !== primarySet && settings.accentRatio > 0 ? createWallKit(accentSet) : null;
    // wall kits by texture set: the default mix plus any the map asks for
    // (map.wallTextureAt), created on demand
    const wallKits = new Map<TextureSetId, WallKit>([[primarySet, primaryKit]]);
    if (accentKit) wallKits.set(accentSet as TextureSetId, accentKit);
    function wallKitFor(setId: TextureSetId): WallKit {
      let kit = wallKits.get(setId);
      if (!kit) {
        kit = createWallKit(setId);
        wallKits.set(setId, kit);
      }
      return kit;
    }
    // floor kits are created on demand, one per floor texture actually used
    const floorKits = new Map<TextureSetId, WallKit>();
    function floorKitAt(x: number, y: number, m: Pick<GameMap, "floorAt" | "textures"> = map): WallKit | null {
      const choice = settings.floorTextureSet;
      if (choice === "none") return null;
      const fromMap = m.floorAt?.(x, y);
      const deckFloor = isTextureSetId(m.textures?.floor) ? m.textures.floor : DEFAULT_FLOOR;
      const setId = choice !== "map" ? choice : isTextureSetId(fromMap) ? fromMap : deckFloor;
      return floorKitFor(setId);
    }
    function floorKitFor(setId: TextureSetId): WallKit {
      let kit = floorKits.get(setId);
      if (!kit) {
        kit = createWallKit(setId, false);
        kit.floor = true;
        floorKits.set(setId, kit);
      }
      return kit;
    }

    // ceiling kits by texture set: the chosen one, or the map's for a cell
    // (a lift cabin's own), created on demand; none for a plain ceiling
    const ceilingKits = new Map<TextureSetId, WallKit>();
    function ceilingKitAt(x: number, y: number, m: GameMap = map): WallKit | null {
      if (settings.ceilingTextureSet === "none") return null;
      const fromMap = m.ceilingTextureAt?.(x, y);
      const deckCeiling = isTextureSetId(m.textures?.ceiling) ? m.textures.ceiling : undefined;
      const setId = isTextureSetId(fromMap) ? fromMap : (deckCeiling ?? settings.ceilingTextureSet);
      let kit = ceilingKits.get(setId);
      if (!kit) {
        kit = createWallKit(setId, false);
        ceilingKits.set(setId, kit);
      }
      return kit;
    }
    const mapLightState = createMapLightState(map);
    // the walls' relief depth: the map's own, else the settings'
    const reliefDepth = map.reliefDepth ?? settings.reliefDepth;
    // the floors have a relief depth of their own (0: the Asset Manager's own baseline, so a texture's tuned depth is
    // what shows - not multiplied by whatever the walls' depth is set to)
    const floorDepth = settings.floorReliefDepth > 0 ? settings.floorReliefDepth : FLOOR_BASE_DEPTH;
    // props follow the wall profile: flat (or beveled) walls, flat props
    const propReliefDepth = settings.wallProfile === "relief" ? reliefDepth : 0.0005;
    // the static lights, baked (see lightGrid.ts) - every lit material reads
    // it once the scene is built
    const lightGrid = createLightGridUniforms(map.world !== "scifi" || !!map.weather || !!map.lightning);
    const puddles = createPuddleProps(scene, lightGrid, wallHeight, () => kitTexture(sceneImage("puddle_large")?.url ?? `${import.meta.env.BASE_URL}${PUDDLE_MASK_PATH}`));

    const reflectionTest = !doorPreview ? addReflectionTestSphere(scene, lightGrid, map, pos, wallHeight) : undefined;
    // the map as edited since the scene was built (see applyStructure): what the quick preview of an edit shows
    let liveMap = map;
    const gl = renderer.getContext();
    const sunBeams = createSunBeams(scene, settings.particleQuality, effectiveSunBeamMode(settings.sunBeamMode, new URLSearchParams(location.search).get("sunBeams")));
    const bakeRuntime = createBakeRuntime({
      scene, map, settingsRef, latestMapRef, rebakeRef, lightGrid, sunBeams, wallHeight, track, tick,
      max3DTextureSize: gl instanceof WebGL2RenderingContext ? gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) : 0,
      getLiveMap: () => liveMap,
      getStageFacing: () => {
        const { x, z, tx, tz } = animRef.current?.to ?? liveRef.current;
        const length = Math.hypot(tx - x, tz - z) || 1;
        return [(tx - x) / length, (tz - z) / length];
      },
      getMapLights: () => mapLightState.mapLights,
      isDisposed: () => disposed,
    });
    bakeRuntime.start(settings);
    bakeRuntime.bindRebake();
    const { effectPanels } = mapLightState;
    const deckLampColor = lampColor(map);

    // prop side/top kits by texture set, created on demand
    const propKits = new Map<string, WallKit>();
    const sharedPropKitFor = (setId: string, paths?: TextureSetFiles, normal?: number) => {
      const key = normal === undefined ? setId : `prop:${setId}:${normal}`;
      let kit = propKits.get(key);
      if (!kit) {
        kit = createWallKit(setId, false, false, paths);
        propKits.set(key, kit);
      }
      return kit;
    };
    // A roof's kit: a wall set's maps, copied and set to repeat (a roof's
    // surface runs past the texture's one tile along its slope; the walls'
    // maps clamp). One per set, among the prop kits.
    const roofKitFor = (setId: string) => {
      const key = `roof:${setId}`;
      let kit = propKits.get(key);
      if (!kit) {
        const made = createWallKit(setId, false);
        const copies = new Map<THREE.Texture, THREE.Texture>();
        const repeating = (tex: THREE.Texture | null) => {
          if (!tex) return tex;
          let copy = copies.get(tex);
          if (!copy) {
            copy = tex.clone();
            copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
            copy.needsUpdate = true;
            copies.set(tex, copy);
            made.textures.push(copy);
          }
          return copy;
        };
        for (const mat of kitMaterials(made)) {
          mat.map = repeating(mat.map);
          mat.normalMap = repeating(mat.normalMap);
          mat.emissiveMap = repeating(mat.emissiveMap);
          mat.roughnessMap = repeating(mat.roughnessMap);
          mat.metalnessMap = repeating(mat.metalnessMap);
        }
        propKits.set(key, made);
        kit = made;
      }
      return kit;
    };
    // the loot items' sprites (all of them: a crate may spill any - in a game that has loot)
    for (const id of noLoot ? [] : Object.keys(ITEM_TYPES)) {
      if (!doorPreview && !isSharedPickupId(id)) sharedPropKitFor(`item_${id}`);
    }
    const labelHex = /^#?([0-9a-f]{6})$/i.exec(map.labelColor ?? "")?.[1];
    const labelPaint: [number, number, number] = labelHex
      ? [0, 2, 4].map((i) => parseInt(labelHex.slice(i, i + 2), 16)) as [number, number, number]
      : LABEL_PAINT;
    const labelPaintDark: [number, number, number] = labelHex
      ? labelPaint.map((c) => Math.round(c * 0.85)) as [number, number, number]
      : LABEL_PAINT_DARK;
    const doorCells = createDoorCells({
      getMap: () => liveMap, typeOf: id => doorPreview ?? doorType(id), createKit: id => createWallKit(id, false),
    });
    // materials made beside the kits' (labeled door panels, see-through
    // bridge decks), kept in step with the material settings like theirs
    const ownMaterials: THREE.MeshStandardMaterial[] = [];
    // Top-down: the upright sprites (NPCs and loose
    // items) are edge-on from above, so they lie down as icons - on the floor,
    // the top of the picture toward the top of the screen, no bigger than a
    // cell (items grown, they are small). Put back when the view is left.
    const flatState = new WeakMap<THREE.Object3D, { scale: THREE.Vector3; child?: THREE.Object3D; childPos?: THREE.Vector3 }>();
    const flatRoots = new Set<THREE.Object3D>();
    function lieFlat(root: THREE.Object3D, child: THREE.Mesh | undefined, grow = 1) {
      let st = flatState.get(root);
      if (!st) {
        st = { scale: root.scale.clone(), child, childPos: child?.position.clone() };
        flatState.set(root, st);
      }
      flatRoots.add(root);
      root.rotation.order = "YXZ";
      root.rotation.set(-Math.PI / 2, -topdown.yaw, 0);
      const plane = (child ?? (root as THREE.Mesh)).geometry as THREE.PlaneGeometry | undefined;
      const w = plane?.parameters?.width;
      const h = plane?.parameters?.height;
      const k = grow * (w && h ? Math.min(1, 0.95 / Math.max(w, h)) : 1);
      root.scale.copy(st.scale).multiplyScalar(k);
      if (child) child.position.set(0, 0, 0.02);
    }
    function layFlatSprites() {
      if (!topdown.on) {
        if (flatRoots.size) {
          for (const root of flatRoots) {
            const st = flatState.get(root);
            root.rotation.order = "XYZ";
            root.rotation.x = 0;
            root.rotation.z = 0;
            if (st) {
              root.scale.copy(st.scale);
              if (st.child && st.childPos) st.child.position.copy(st.childPos);
            }
          }
          flatRoots.clear();
        }
        return;
      }
      for (const entry of actorMeshes.values()) {
        lieFlat(entry.mesh, undefined);
        entry.mesh.position.y = floorY(Math.round(entry.mesh.position.x), Math.round(entry.mesh.position.z)) + 0.05;
      }
      for (const item of looseItems.values()) {
        if (item.taken) continue;
        // (the relief mesh is the template's child: centered on the item, then raised by its own
        // depth, so the back of the relief doesn't sink into the floor)
        const mesh = item.obj.children[0] as THREE.Mesh | undefined;
        lieFlat(item.obj, mesh, ITEM_TOPDOWN_GROW);
        if (mesh?.geometry) {
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          const box = mesh.geometry.boundingBox;
          if (box) mesh.position.set(0, 0, -box.min.z + 0.01);
        }
      }
    }
    // The debug normal / depth views draw a material's own map as its colour
    // (unlit: black base, the map as its emissive); the feature switches for
    // the sprites' normal maps and metalness (the wall kits' are set every
    // frame with the other sliders). Run when they change, and now and then
    // while one is on (sprites come and go).
    const flatNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    flatNormal.needsUpdate = true;
    const midGrey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    midGrey.needsUpdate = true;
    const mapViewSaved = new WeakMap<
      THREE.MeshStandardMaterial,
      { color: THREE.Color; emissive: THREE.Color; emissiveIntensity: number; emissiveMap: THREE.Texture | null }
    >();
    let materialViewApplied = "";
    let materialViewTick = 0;
    const postPipeline = createPostPipeline({ renderer, scene, camera, settingsRef, latestMapRef });
    function applyMaterialViews(s: ViewportSettings) {
      const mapView = s.geometryView === "normals" || s.geometryView === "depth";
      const active = mapView;
      if (!active && materialViewApplied === "") return;
      const key = s.geometryView;
      materialViewTick++;
      if (key === materialViewApplied && materialViewTick % 45 !== 0) return;
      materialViewApplied = active ? key : "";
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          const mat = m as THREE.MeshStandardMaterial;
          if (!mat.isMeshStandardMaterial) continue;
          const saved = mapViewSaved.get(mat);
          if (mapView) {
            if (!saved) mapViewSaved.set(mat, { color: mat.color.clone(), emissive: mat.emissive.clone(), emissiveIntensity: mat.emissiveIntensity, emissiveMap: mat.emissiveMap });
            const maps = viewMaps.get(mat);
            const tex = s.geometryView === "normals" ? (maps?.normal ?? mat.normalMap ?? flatNormal) : (maps?.depth ?? midGrey);
            if (mat.emissiveMap !== tex) {
              mat.emissiveMap = tex;
              mat.needsUpdate = true;
            }
            mat.color.setHex(0x000000);
            mat.emissive.setHex(0xffffff);
            mat.emissiveIntensity = 1;
          } else if (saved) {
            mat.color.copy(saved.color);
            mat.emissive.copy(saved.emissive);
            mat.emissiveIntensity = saved.emissiveIntensity;
            mat.emissiveMap = saved.emissiveMap;
            mat.needsUpdate = true;
            mapViewSaved.delete(mat);
          }
        }
      });
    }
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 1 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 1 });
    // black backing behind every relief wall face, a little behind the deepest
    // recess: a height map that doesn't tile exactly leaves slivers between
    // panels that would show what's behind the wall (the next room, the floor)
    const backingPositions: number[] = [];
    // (the wall kit each belongs to: a texture with holes in it gets none, so what's behind shows)
    const backingPanels: BackingPanel[] = [];
    const backingMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, vertexColors: true });
    backingMat.visible = settings.wallBacking;
    let backingColorSerial = 0;
    // Stable during inspection: adjacent faces get widely separated hues.
    const backingColor = () => new THREE.Color().setHSL((0.13 + backingColorSerial++ * 0.61803398875) % 1, 0.85, 0.55);
    const backingColors: number[] = [];
    const sky = createSkySurface({
      map, scene, loader, bust,
      setWaterSky: (texture) => decals.setWaterSky(texture),
      isDisposed: () => disposed,
    });

    const { geometries, wallGeo, floorGeo } = createBaseGeometry({ settings, wallHeight });
    const floorOpenings = createFloorOpenings(geometries);

    const group = new THREE.Group();
    scene.add(group);
    trackViewportMatrixChildren(scene, group);
    doorPanelsRef.current.clear();
    doorAnimsRef.current.clear();

    // decals land on surface panels as they get placed (relief ones arrive
    // asynchronously)
    // world heights of a walkable cell's floor and ceiling
    // (`liveMap`: the map as edited since - what the quick preview shows, and
    // what sight, picking and heights go by - see applyStructure)
    // the black backing behind the relief walls (one mesh; left off while a quick preview shows)
    let backingObject: THREE.Object3D | null = null;
    const floorY = (x: number, y: number) => floorHeight(liveMap, x, y) * wallHeight;
    const ceilingY = (x: number, y: number) => ceilingHeight(liveMap, x, y) * wallHeight;

    const decals = new DecalLibrary({
      baseUrl: import.meta.env.BASE_URL,
      bust,
      loader,
      textureCache: cache.decalTextures,
      geometryCache: cache.decalGeometries,
      manifest: (cache.decalManifest ??= fetchDecalManifest(import.meta.env.BASE_URL, bust)),
      wallHeight,
      lightMaterial: (material) => useLightGrid(material, lightGrid),
      levels: (cell) => ({ floor: floorY(cell.x, cell.y), ceiling: ceilingY(cell.x, cell.y) }),
      // standing water lies over the floor's highest relief
      waterLift: floorDepth * 0.9 + 0.004,
      parent: group,
    });
    if (settings.decalsEnabled) track(decals.add(map.decals ?? []));
    const stopSharedDecals = onSharedDecalsChanged(ids => {
      const specs = latestMapRef.current.decals ?? [];
      if (!disposed && ids.has("puddle_large") && latestMapRef.current.props?.some(spec => spec.prop === PUDDLE_PROP)) rebuildSoon({ kind: "puddle", id: "puddle_large" });
      if (!disposed && settings.decalsEnabled && specs.some(spec => ids.has(spec.decal))) {
        track(decals.reset(specs));
        logRefresh(false, [...ids].filter(id => specs.some(spec => spec.decal === id)).map(id => ({ kind: "decal", id })));
      }
    });
    // dev-only: inspect from the console
    if (import.meta.env.DEV && !doorPreview) Object.assign(window, { __voidcrewDecals: decals });

    let reliefStats: ReliefStats | null = null;

    const {
      disposeGlass, syncGlass, facingSurfaces, markSurface, placeWalls, wallBoundaries, placeFloors, ceilingTiles, ceilingMaterial, placeCeilings, kits,
    } = createStructuralSurfaces({
      settings, map,
      group, lightGrid, wallHeight, primarySet, accentSet, accentKit, wallKits, wallKitFor, floorKitAt,
      ceilingKitAt, floorDepth, reliefDepth, get litCells() { return mapLightState.litCells; }, get litColors() { return mapLightState.litColors; },
      get effectCells() { return mapLightState.effectCells; }, effectPanels, deckLampColor,
      addDoor: doorCells.read, ownMaterials, floorMat, ceilMat,
      backingPanels, sky, decals, geometries, floorGeo, registerFloor: floorOpenings.register,
    });
    // floor glow fixtures, lifted above the floor relief once it's built
    const floorStrips: THREE.Mesh[] = [];

    const { buildRelief, lodScale, farReliefLevels, fenceLevelsOf, addPropLods, loadWithRetry } = createReliefGeometry({
      settings,
      settingsRef, get disposed() { return disposed; }, tick, cache, reliefDepth, decals,
    });

    const { buildBacking } = createWallBacking({
      get disposed() { return disposed; }, cache, group, reliefDepth, backingPositions,
      backingPanels, backingMat, backingColor, backingColors, geometries,
      get backingObject() { return backingObject; }, set backingObject(value) { backingObject = value; },
      loadWithRetry,
    });

    track(buildBacking()).catch((err) => console.error("Wall backing build failed:", err));

    const { joinEdgeCells, wallGeometry, joinedStrips } = createStructuralWalls({
      settings, doorPreview,
      get disposed() { return disposed; }, group, track, wallHeight, primaryKit, geometries, wallGeo,
      set reliefStats(value: ReliefStats | null) { reliefStats = value; }, placeWalls, kits, buildRelief, farReliefLevels,
      seamOverride: map, boundaries: wallBoundaries,
      invalidateCulling: () => invalidateCulling(),
    });

    // every kit, for per-frame material updates and disposal (the props'
    // made as they're built, after this)
    if (doorCells.hasSplit() && !doorPreview) preloadSplitDoorSound();
    const deckKits = [
      ...kits,
      ...floorKits.values(),
      ...ceilingKits.values(),
    ];
    const allKits = () => [...deckKits, ...doorCells.kits(), ...propKits.values()];

    createStructuralTiles({
      track, isRelief, floorKits, ceilingKits, floorDepth,
      floorGeo, placeFloors, placeCeilings, floorStrips, buildRelief,
      farReliefLevels,
    });

    const loadTexture = (url: string) => new Promise(resolve => {
      const key = busted(url);
      if (cache.textures.has(key)) resolve(undefined);
      else cache.textures.set(key, loader.load(key, resolve, undefined, resolve));
    });
    const { hybrid, buildPropRelief, refresh: refreshDoors, wears: doorWears } = createStructuralDoors({
      settings,
      doorPanelsRef, doorAnimsRef, openDoorsRef, loadTexture, get disposed() { return disposed; }, group, track, wallHeight,
      reliefDepth, doors: doorCells, floorY, buildRelief, lodScale, labeledPanelMaterial,
      get doorGroups() { return doorGroups; }, lightGrid, ownMaterials, geometries,
    });

    const { cabinGlass, buildPillar, buildChamfer } = createStructuralProps({
      wallHeight, wallKitFor, propReliefDepth, sharedPropKitFor, ownMaterials, backingMat, backingColor,
      geometries, buildRelief, joinEdgeCells, wallGeometry, hybrid,
    });

    // ---- fences and blocks (see game/fences.ts) ----
    // Their floor marks while editing: a hatched square for a block, strips for the fences (amber, cyan, green)
    const fences = createFenceMarkers({ geometries, reliefDepth, editModeRef });
    // the doors, by door cell key (the editor's selection)
    const doorGroups = new Map<string, THREE.Object3D>();
    const propModels = createPropModels({
      primarySet, sharedPropKitFor: (id, normal) => sharedPropKitFor(id, undefined, normal), roofKitFor, settingsRef, wallHeight, propReliefDepth, hybrid, buildPuddle: puddles.build,
      buildPropRelief, farReliefLevels, fenceLevelsOf, geometries, fences, lightGrid, ownMaterials, kitTexture,
      busted, markSprite, propKits, createWallKit, cabinGlass, cavity,
      buildOperableFloor: createOperableFloorSurface({
        floorGeo, floorMat, sideMaterial: primaryKit.sideMat, floorDepth, isRelief, floorKitFor, buildRelief, kitTexture, geometries, ownMaterials,
      }),
    });
    const propScene = createPropScene({
      map, group, wallHeight, reliefDepth, primarySet, floorY, wallKitFor, buildPillar, buildChamfer, puddleLift: floorDepth + 0.004,
      buildFence: propModels.buildFence, buildPropTemplate: propModels.buildPropTemplate,
      bindPropShadow: propModels.shadows.bind, onPropFarChanged: () => invalidateCulling(),
      addPropLods, lightGrid, track, fences, editModeRef, propWiresRef,
      onModelReady: model => {
        earlyCompilation?.include(model);
        earlyUploads?.include(model);
      },
      floorOpenings, floorSetAt: (m, x, z) => floorKitAt(x, z, m)?.id,
    });
    const { propObjects, markedProps, applyProps, getPlacementRevision } = propScene;
    const propShadowBatch = createPropShadowBatch(scene, group, propObjects, propModels.shadows);
    const vegetationImpostors = doorPreview ? undefined : createVegetationImpostors({
      renderer, group, lightGrid, propObjects, getPropSpecs: propScene.getPropSpecs, getPlacementRevision,
      setPropFar: propScene.setPropFar, editModeRef, settingsRef,
      // (sightView is made further down: only called once frames run)
      getSightCells: () => getSightCells(),
    });
    const getAttachmentPresence = () => attachmentSourceRef.current?.current ?? null;
    let attachmentPresence = getAttachmentPresence();
    propScene.setAttachmentPresence(attachmentPresence);
    // static props are drawn in instanced batches; `?propInstances=0` draws every one by itself (diagnosis)
    const propInstances = !doorPreview && new URLSearchParams(location.search).get("propInstances") !== "0"
      ? createStaticPropInstances(scene, propObjects, markedProps) : undefined;

    // the robots as the smoke feels them (see updateActors)
    const smokeBodies: SmokeBody[] = [];
    const smokeFire = createSmokeFire({
      scene, group, camera, map, getLatestMap: () => latestMapRef.current, settings, lightGrid,
      wallHeight, floorY, ceilingY, geometries, editModeRef, hiddenLayersRef, selectedSmokeRef, sunBeams,
      getFogOfWarCells: () => cellRevealRef.current ? getLitCells() : undefined,
    });
    const venting = atmosphereRef.current && map.world === "scifi" ? createVenting(group, wallHeight, soundBlocked) : undefined;
    let glassRevision = -1;
    let lastPreviewGlass: ReturnType<typeof previewGlass>;
    const updateVenting = venting && ((dt: number, x: number, z: number) => {
      const air = atmosphereRef.current;
      const active = air && latestMapRef.current.id === map.id && !editModeRef.current;
      const revision = active ? air.revision() : -2;
      const preview = previewGlass();
      if (revision !== glassRevision || preview !== lastPreviewGlass) {
        syncGlass((cell, side, original) => stagedGlassFinish(preview, cell, side, original,
          (active ? air.finish(cell, side) : undefined) ?? original));
        lastPreviewGlass = preview;
        glassRevision = revision;
      }
      setVacuumAudio(!!active && air.airAt({ x: Math.round(x), y: Math.round(z) }) < VACUUM_AIR);
      smokeFire.setAirForces(venting.update(active ? air.vents() : [], dt));
    });
    // a lever, button or plate switched emitters on or off (see emitterStore.ts): the particle systems are made anew -
    // only when the set of shown emitters really changed
    const offEmitters = emitterView.subscribe(() => {
      const m = latestMapRef.current;
      smokeFire.readForces(m);
      if (!smokeFire.shownChanged(m)) return;
      smokeFire.applySmoke(m);
      if (m.smokes?.some((s) => s.effect === "beam" && beamOf(s.beam).light > 0)) {
        lightFixtures.applyLights(m);
        bakeRuntime.bakeAfterLightEdit();
      }
      liveEdits.bumpSceneVersion();
    });

    const editorMarkers = createEditorMarkers({
      group, camera, map, geometries, floorY, wallHeight, reliefDepth, editModeRef, hiddenLayersRef, selectedSoundRef,
      selectedActorRef, getLatestMap: () => latestMapRef.current, waypointFloorLift: (isRelief ? floorDepth : 0) + 0.006,
    });
    const { soundMarkers, linkPlates, buildSoundMarkers } = editorMarkers;

    const lootChalk = createLootChalk({ map, markedProps, propObjects, propKits, ownMaterials, lightGrid, cavity });
    const itemsLoot = createItemsLoot({
      group, map, getLatestMap: () => latestMapRef.current, lootRef, getVisibleCells: () => getSightCells(),
      draggedWorldItem, markLooted: lootChalk.markLooted, isDisposed: () => disposed, track, geometries, grids: cache.grids,
      sharedPropKitFor, loadWithRetry, buildPropRelief, lightGrid, propReliefDepth, wallHeight, floorY,
      plateOffsetAt: propScene.plateOffsetAt,
    });
    const { buildItems, clearItems, updateLoot, looseItems } = itemsLoot;

    // a copy of the kit's panel material whose diffuse has the door's label
    // stenciled into the panel's label field
    async function labeledPanelMaterial(spec: DoorSpec, kit: WallKit, split: boolean): Promise<THREE.MeshStandardMaterial> {
      const setPaths = TEXTURE_SETS[kit.id as TextureSetId];
      const image = (await loader.loadAsync(busted(setPaths.diffuse))).image as HTMLImageElement;
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);

      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const paint = (img: { width: number; height: number; rgba: Uint8Array }, ox: number, oy: number) => {
        for (let y = 0; y < img.height; y++) {
          for (let x = 0; x < img.width; x++) {
            const i = (y * img.width + x) * 4;
            if (!img.rgba[i + 3]) continue;
            const o = ((oy + y) * canvas.width + ox + x) * 4;
            pixels.data[o] = img.rgba[i];
            pixels.data[o + 1] = img.rgba[i + 1];
            pixels.data[o + 2] = img.rgba[i + 2];
          }
        }
      };

      // a lift door shows its deck's number at the top of the field, upright
      const field = { ...DOOR_LABEL_AREA };
      if (spec.kind === "lift") {
        const number = renderText(String(map.deck), DOOR_LABEL_MAX_SCALE, labelPaint, labelPaintDark, 0.06, seededRandom(String(map.deck)));
        paint(number, field.x + Math.floor((field.w - number.width) / 2), field.y);
        field.y += number.height + DOOR_NUMBER_GAP;
        field.h -= number.height + DOOR_NUMBER_GAP;
      }
      if (spec.label) {
        // the biggest stencil that fits the rest of the field, up to a
        // readable maximum (turned to run down the panel if it's vertical)
        const stencil = (scale: number) => {
          const text = renderText(spec.label!, scale, labelPaint, labelPaintDark, 0.06, seededRandom(spec.label!));
          return spec.labelVertical ? turnClockwise(text) : text;
        };
        let label = stencil(1);
        for (let scale = DOOR_LABEL_MAX_SCALE; scale >= 1; scale--) {
          label = stencil(scale);
          if (label.width <= field.w && label.height <= field.h) break;
        }
        paint(label, field.x + Math.floor((field.w - label.width) / 2), field.y + Math.floor((field.h - label.height) / 2));
      }
      ctx.putImageData(pixels, 0, 0);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.magFilter = THREE.NearestFilter;
      const material = split ? kit.wallMat.clone() : new THREE.MeshStandardMaterial({
        map: texture,
        normalMap: kit.wallMat.normalMap,
        aoMap: kit.wallMat.aoMap,
        roughness: settingsRef.current.roughness,
        metalness: settingsRef.current.metalness,
        // (the hybrid doors' pixel edge: see the map's relief mode)
        alphaTest: settings.reliefMode === "smooth" ? 0.5 : 0,
      });
      if (split) {
        material.map = texture;
        // (a clone copies the marks of what was patched into its source, but not the patches)
        delete material.userData.lightGrid;
        delete material.userData.weatherSurface;
        viewMaps.set(material, viewMaps.get(kit.wallMat)!);
        material.userData.tuneId = kit.id;
      }
      addDirectLightOcclusion(material, cavity);
      // (a door panel is the deck's own: it takes the ship's livery)
      material.userData.accent = true;
      ownMaterials.push(material);
      kit.textures.push(texture);
      return material;
    }

    const trim = createTrim({
      map, group, geometries, ownMaterials, kitTexture, bust, floorY, wallHeight, primaryKit,
      settings, floorKitAt, isRelief, floorMat, buildRelief, floorDepth, track,
    });

    const lightFixtures = createLightFixtures({
      map, group, wallHeight, geometries, floorStrips, ceilingKitAt, ceilingY, lights: mapLightState, ceilingTiles, ceilingMaterial,
    });
    const { addFlash, updateLightPool } = createLightPool({
      map, scene, settings, settingsRef, lightGrid, wallHeight, lights: mapLightState, getLiveMap: () => liveMap, openDoorsRef, getReveal: () => cellRevealRef.current,
      getActorMeshes: () => actorMeshes, smokeFire, actorsRef, getActorEffectLights: () => actorEffects.getLights(),
      refreshSight: (party, range) => {
        profBegin("sightRecompute");
        const changed = updateSight(party, range);
        profEnd("sightRecompute");
        profBegin("sightApply");
        if (applySight(changed)) propShadowBatch.invalidate();
        floorOpenings.refreshVisibility();
        profEnd("sightApply");
        return getLitCells();
      },
    });
    const topdown = topdownRef.current;
    const sightView = createSightView({
      getLiveMap: () => liveMap, camera, decals, facingSurfaces, floorDepth, group, joinedStrips,
      onTopdownExitRef, openDoorsRef, getReveal: () => cellRevealRef.current, seesAll: () => !!externalViewRef.current && !externalViewRef.current.keepsCamera, reliefDepth, scene, setTopdownOn, topdown, topdownToggleRef,
      wallHeight, getPlacementRevision, propsHidden: () => !!editModeRef.current && hiddenLayersRef.current.has("prop"),
    });
    const { setTopdown, updateSight, applySight, cullFacing, cellOf, getSightCells, getLitCells, getVisibleProps, invalidateSight, invalidateCulling } = sightView;
    const liveEdits = createLiveEdits({
      setLiveMap: (next) => { liveMap = next; }, invalidateSight, invalidateCulling,
      getBackingObject: () => backingObject, accentKit, accentSet, applyLightsRef, applyProps, bakeRuntime,
      refreshDoors: cells => refreshDoors(cell => cells.has(cell.key)), buildItems, buildSoundMarkers, ceilingKitAt, ceilMat, clearItems, decals, doorPreview, facingSurfaces,
      floorKitAt, floorMat, group, joinedStrips, lightFixtures, lightGrid, map, markSurface, primarySet, registerFloor: floorOpenings.register,
      settings, settingsRef, sky, smokeFire, track, wallHeight, wallKitFor,
    });

    // (a view from outside draws its own figure, lit as the NPCs are)
    let attachedView: typeof externalView;
    let detachView: (() => void) | undefined;
    // (called only on a click or Use, after the scene and its raycasts exist)
    const viewPicking: ViewPicking = { at: (ndc) => interactionRaycasts.pickTarget(ndc), talkNear: (x, z) => interactionRaycasts.talkNear(x, z) };
    const attachExternalView = (view: typeof externalView) => {
      if (view === attachedView) return;
      detachView?.();
      attachedView = view;
      detachView = view?.attach(scene, (material, normal, normalMap) => {
        markSprite(material, normal, normalMap);
        useLightGrid(material, lightGrid);
      }, viewPicking, smokeFire.addViewSmoke);
    };
    attachExternalViewRef.current = attachExternalView;
    attachExternalView(externalViewRef.current);
    const actorRendering = createActorRendering({
      map, group, wallHeight, reliefDepth, lightGrid, smokeBodies, bust, busted, kitTexture,
      textures: cache.textures, markSprite, ceilingY, getSightCells,
      warmupLoader: warmup ? loader : undefined,
      isDisposed: () => disposed, isReady: () => ready, afterReady, liveRef, aimFocusRef, aimingRef,
      settingsRef, getSpriteLean: () => spriteLeanRef.current, getActorShadow: () => actorShadowRef.current, getActorGlow: () => actorGlowRef.current, actorsRef, addFlash, soundBlocked, creatureSoundMuted: () => !!editModeRef.current || !!doorPreview,
      getAttachmentPresence: () => actorAttachmentSourceRef.current?.current ?? null,
    });
    const { actorMeshes, updateActors, alphaAt } = actorRendering;
    // the NPCs' torches, lanterns and pipes (see actorEffects.ts)
    const actorEffects = createActorEffects({
      scene, lightGrid, particleQuality: settings.particleQuality, floorY, ceilingY,
      getPresence: () => actorAttachmentSourceRef.current?.current ?? null,
    });
    const interactionRaycasts = createInteractionRaycasts({
      group, camera, topdown, latestMapRef, lockedLayersRef, editModeRef, interactionCallbacks,
      objectLayer, propObjects, looseItems, decals, getEventMarkers: () => eventMarkers,
      wallHeight, actorsRef, actorMeshes, alphaAt,
      getAttachmentPresence, onAttachmentTouch: action => onTouchRef.current?.(action),
    });
    const { useInteraction, interactionWallCenter } = interactionRaycasts;
    if (interactionUseRef) interactionUseRef.current = useInteraction;
    const combatAiming = createCombatAiming({
      container, scene, group, camera, wallHeight, doorPreview: !!doorPreview, aimFrameRef, partyCoverRef, partyStrikesRef,
      windowShotsEnabled: () => latestMapRef.current.id === map.id && !!latestMapRef.current.windowShots,
      cellOf, getSceneVersion: liveEdits.getSceneVersion, actorsRef, actorMeshes, alphaAt, addFlash,
    });
    if (enemyWindowRayRef) enemyWindowRayRef.current = combatAiming.enemyWindowRay;
    const { updateAimFrame, updatePartyCover, updateTracers } = combatAiming;

    const stopResize = observeViewportSize(container, renderer, camera, () => settingsRef.current.fov);
    // everything to wait for is queued by now: nothing may be pending at all
    checkReady();

    const picking = createEditPicking({
      camera, group, topdown, wallHeight, reliefDepth, getLiveMap: () => liveMap, floorY, ceilingY,
      latestMapRef, lockedLayersRef, hiddenLayersRef, actorsRef, editToolRef, editHoverRef,
      ownsDrag: obj => pointerInput.ownsDrag(obj), isDragging: () => pointerInput.isDragging(),
    });
    const pointerInput = createPointerInput({
      canvas: renderer.domElement, camera, group, topdown, latestMapRef,
      cameraPullback: settings.cameraPullback, wallHeight, floorY, ceilingY,
      levelPoint: picking.levelPoint, editTargetAt: picking.editTargetAt, thingsAt: picking.thingsAt, toolLocked: picking.toolLocked,
      actorsRef, actorMeshes, looseItems, lootRef, mapLightState, propObjects, doorGroups,
      interactionCallbacks, interactionRaycasts, editModeRef, editToolRef, editHoverRef,
      onTouchRef, onEditRef, onEditPaintRef, onEditDragRef, onEditAdjustRef,
      selectedLightRef, selectedPropRef, selectedDecalRef, selectedItemRef,
    });
    const topdownControls = createTopdownControls({ canvas: renderer.domElement, topdown, editModeRef, setTopdown });
    const selectionBox = createSelectionBox({
      scene, camera, group, geometries, topdown, settingsRef, wallHeight, floorY, ceilingY, pointLight, doorPreview,
      getEventMarkers: () => eventMarkers, actorMeshes, looseItems, doorGroups, linkPlates,
      smokeMarkers: smokeFire.smokeMarkers, soundMarkers, propObjects, mapLightState, editModeRef, editToolRef,
      picking, onEditHoverRef, areaGhostRef, selectedActorRef, selectedDoorRef, selectedLinkRef,
      selectedDecalRef, selectedSmokeRef, selectedSoundRef, selectedItemRef, selectedPropRef,
      selectedLightRef, selectedEventRef,
    });

    const applySceneStage = createSceneStageView({
      camera, propObjects, markedProps, getLiveMap: () => liveMap, wallHeight, onPropChanged: propShadowBatch.invalidate,
    });
    const doorSounds = createDoorSoundPlayer({
      doorAt: cell => latestMapRef.current.doors?.find(spec => spec.cell.x === cell.x && spec.cell.y === cell.y),
      typeOf: doorType,
      blocked: soundBlocked,
      floorY: (x, y) => floorHeight(latestMapRef.current, x, y) * wallHeight,
      wallHeight,
    });
    const offDoorSounds = doorPreview ? undefined : subscribeDoorSounds(event => {
      if (!editModeRef.current) doorSounds.hear(event);
    });
    const frameLoop = createFrameLoop({
      applySceneStage,
      getLiveMap: () => liveMap, getSightCells, getVisibleProps,
      isDisposed: () => disposed, isReady: () => ready,
      hasPendingSceneWork: () => buildsPending > 0 || texturesLoaded < texturesTotal,
      actorMeshes, actorsRef, aimFocusRef, aimFrameRef, aimingRef, allKits, ambient, animRef,
      applyMaterialViews, backingMat, bakeRuntime, billboardView: propModels.billboardView, vegetationImpostors, camera, cavity, ceilingY, cullFacing,
      decals, doorAnimsRef, doorPreview, downAtRef, editModeRef, editorMarkers, facingSurfaces, fadeLevelRef,
      playDoorMotion: doorSounds.motion,
      plateOffsetAt: propScene.plateOffsetAt,
      externalViewRef, fadeRef, fences, floorY, fog, fogBackground, setHorizon: sky.setHorizon, freeTickRef, hiddenLayersRef, itemsLoot, latestMapRef,
      layFlatSprites, lightFixtures, lightGrid, liveRef, map, mapLightState, newMap, onStatsRef, ownAccents,
      ownMaterials, peekRefRef, pointLight, postPipeline, propObjects, propInstances, markedProps, getPlacementRevision, getReliefStats: () => reliefStats,
      reflectionTest, puddles, renderer, rideRef, scene,
      syncPropShadows: propShadowBatch.sync,
      selectionBox, settings, settingsRef, setTopdown, shaftLight, shipAccentRef, smokeBodies, smokeFire, actorEffects, updateVenting,
      topdown, topdownControls, transitRef, updateActors, updateAimFrame,
      updateEventMarkers: () => updateEventMarkers(), updateLightPool,
      updateLockMarkers: () => updateLockMarkers(), updatePartyCover, updateTracers, wallHeight,
      updateLoot: (x, z, y, faceX, faceZ) => {
        propScene.updatePlateProps();
        const present = getAttachmentPresence();
        if (present !== attachmentPresence) {
          attachmentPresence = present;
          propScene.setAttachmentPresence(present);
          pointerInput.clearAttachmentHover();
        }
        updateLoot(x, z, y, faceX, faceZ);
      },
    });
    const events = createEventMarkers({
      scene, latestMapRef, editModeRef, hiddenLayersRef, decals, floorY, ceilingY, wallHeight, interactionWallCenter,
    });
    const { eventMarkers, updateEventMarkers, updateLockMarkers } = events;
    if (warmup && (buildsPending > 0 || texturesLoaded < texturesTotal) &&
      renderer.extensions.has("KHR_parallel_shader_compile")) {
      // Start linking whatever is already assembled while the remaining
      // assets load. The final pass includes async geometry and map variants.
      lightObjectMaterials(group, lightGrid);
      applyMaterialViews(settingsRef.current);
      const { x, z } = liveRef.current;
      updateActors(x, z);
      const detached = [...propObjects.values()].filter(prop => !prop.parent);
      earlyCompilation = startEarlyWarmupCompilation(renderer, scene, camera, postPipeline.warmupOutputs(false), detached, () => disposed);
      earlyUploads = createEarlyTextureWarmup(renderer, warmupTextures(renderer, [scene, ...detached]), () => disposed);
      earlyUploads.schedule();
    }
    const sceneRefresh = createSceneRefresh({
      getMap: () => latestMapRef.current, scene, primarySet, isReady: () => ready, isDisposed: () => disposed,
      mapsShown: () => materialViewApplied === "",
      deckKits: () => new Set([...kits, ...wallKits.values(), ...floorKits.values(), ...ceilingKits.values()]),
      doorWears, refreshDoors: async (types, textures) => {
        const keys = await refreshDoors(cell => !!cell.spec.type && types.has(cell.spec.type), textures);
        if (doorCells.hasSplit() && !doorPreview) preloadSplitDoorSound();
        return keys;
      },
      propKits, ownMaterials, createWallKit, propUsesTexture,
      adoptDepth: async (worn, url) => {
        const to = busted(url);
        const grid = (from: string) => cachedGrid(cache, from, () => loadWithRetry(from, 2));
        const now = await grid(to);
        for (const from of new Set(worn.map(kit => kit.depthUrl))) if (!sameHeights(await grid(from), now)) return false;
        if (disposed) return false;
        for (const kit of worn) {
          moveReliefs(cache, kit.depthUrl, to);
          kit.depthUrl = to;
          kit.shape = { ...kit.shape, depth: url };
        }
        return true;
      },
      copyMapViews: (from, to) => { viewMaps.set(to, viewMaps.get(from) ?? {}); },
      loadTexture,
      refreshProps: propScene.refreshProps, refreshActors: actorRendering.refreshTypes, refreshItems: itemsLoot.refreshItems,
      bakeSoon: bakeRuntime.bakeSoon,
      onChanged: changed => {
        noteSceneFiles(cache, TEXTURE_SETS);
        // (a light beam ends at the props in its way)
        smokeFire.updateSmokeSpecs(liveMap, liveMap, true);
        liveEdits.bumpSceneVersion();
        invalidateCulling();
        if (!doorPreview) logRefresh(false, [
          ...[...new Set(changed.props.map(index => latestMapRef.current.props?.[index]?.prop))].map(id => ({ kind: "prop" as const, id })),
          ...[...new Set(changed.doors.map(key => doorCells.cells.get(key)?.spec.type))].map(id => ({ kind: "door" as const, id })),
          ...[...changed.actors].map(id => ({ kind: "actor" as const, id })), ...[...changed.items].map(id => ({ kind: "item" as const, id })),
          ...changed.textures.map(id => ({ kind: "texture" as const, id })),
        ]);
        // (the NPCs and the items are made anew within the next frames)
        if (refreshDebugOn()) setTimeout(() => {
          if (disposed) return;
          const surfaces: THREE.Mesh[] = [];
          if (changed.materials.size) group.traverse(object => {
            const { material } = object as THREE.Mesh;
            if (material && (Array.isArray(material) ? material : [material]).some(one => changed.materials.has(one))) surfaces.push(object as THREE.Mesh);
          });
          refreshHighlight.show([
            ...changed.props.flatMap(index => propObjects.get(index) ?? []),
            ...changed.doors.flatMap(key => doorGroups.get(key) ?? []),
            ...[...actorMeshes.values()].filter(entry => changed.actors.has(entry.type)).map(entry => entry.mesh),
            ...[...looseItems].filter(([index]) => changed.items.has(latestMapRef.current.items?.[index]?.item ?? "")).map(([, item]) => item.obj),
          ], surfaces);
        }, 200);
      },
    });
    const refreshHighlight = createRefreshHighlight(scene);
    refreshSceneRef.current = sceneRefresh.refresh;
    frameLoop.start();

    const frameDebug = createFrameDebug({
      renderFrame: frameLoop.renderFrame, getSightCells, camera, group, renderer, smokeFire,
      doorPreview: !!doorPreview,
    });

    return () => {
      disposed = true;
      keepPrograms(renderer);
      keepShaderSources(renderer, [scene], postPipeline.shaderMaterials());
      if (refreshSceneRef.current === sceneRefresh.refresh) refreshSceneRef.current = null;
      buildTask.end();
      refreshHighlight.dispose();
      attachExternalViewRef.current = null;
      detachView?.();
      offDoorSounds?.();
      reflectionTest?.dispose();
      puddles.dispose();
      postPipeline.dispose();
      bakeRuntime.dispose();
      sunBeams.dispose();
      stopRaycastPrep?.();
      liveEdits.dispose();
      frameDebug.dispose();
      frameLoop.dispose();
      vegetationImpostors?.dispose();
      stopResize();
      topdownControls.dispose();
      pointerInput.dispose();
      if (interactionUseRef?.current === useInteraction) interactionUseRef.current = null;
      sightView.dispose();
      container.removeChild(renderer.domElement);
      trim.dispose();
      lootChalk.dispose();
      offEmitters();
      propScene.dispose();
      propShadowBatch.dispose();
      propInstances?.dispose();
      propModels.dispose();
      fences.dispose();
      for (const geo of geometries) geo.dispose();
      // (their textures and relief stay cached for the next build)
      for (const kit of allKits()) {
        kit.wallMat.dispose();
        kit.sideMat.dispose();
        kit.litMat?.dispose();
      }
      for (const mat of ownMaterials) mat.dispose();
    events.dispose();
      postPipeline.disposeFaceMaterials();
      actorRendering.dispose();
      actorEffects.dispose();
      if (enemyWindowRayRef?.current === combatAiming.enemyWindowRay) enemyWindowRayRef.current = null;
      combatAiming.dispose();
      disposeGlass();
      floorMat.dispose();
      ceilMat.dispose();
      lightFixtures.dispose();
      selectionBox.dispose();
      stopSharedDecals();
      sky.stopWaiting();
      decals.dispose();
      disposeLightGrid(lightGrid);
    editorMarkers.disposeLinkPlates();
    if (venting) {
      venting.dispose();
      setVacuumAudio(false);
    }
    smokeFire.dispose();
    editorMarkers.disposeSoundMarkers();
    editorMarkers.disposeWaypoints();
    smokeFire.disposeMarkerDetails();
      backingMat.dispose();
      sky.dispose();
      // the renderer stays for the next build (see SceneCache)
      renderer.renderLists.dispose();
    };
  }, [
    sceneMap,
    awaitingSceneAssets,
    doorPreview,
    ...SCENE_BUILD_SETTINGS.map(key => settings[key]),
    textureVersion,
  ]);

  useEffect(() => attachExternalViewRef.current?.(externalView), [externalView]);

  // On unmount, the scene effect above must release its render targets
  // before WebGLRenderer.dispose() clears their framebuffer properties.
  useEffect(() => () => {
    const cache = cacheRef.current;
    clearSceneCache(cache);
    cache.renderer?.dispose();
    cache.renderer = null;
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-black">
      <div ref={containerRef} data-drop-world className="absolute inset-0" />
      {editMode && (
        <button
          type="button"
          onClick={() => topdownToggleRef.current?.()}
          onPointerDown={(e) => e.stopPropagation()}
          aria-pressed={topdownOn}
          title="Top-down view (O): WASD / arrows pan, Q / E turn, wheel zooms, Ctrl+wheel tilts, middle button drags"
          className={`absolute left-2 bottom-2 z-10 border rounded-sm px-2 py-1 text-[11px] font-mono ${
            topdownOn ? "border-amber-400 bg-amber-400/25 text-amber-200" : "border-neutral-600 bg-black/60 text-neutral-200 hover:bg-neutral-800"
          }`}
        >
          {topdownOn ? "\u2B13 Top-down" : "\u2B12 Top-down"}
        </button>
      )}
      {!doorPreview && <RefreshDebugOverlay/>}
      <div ref={fadeRef} className="pointer-events-none absolute inset-0 bg-black opacity-0" />
      {authoring && !loading && !awaitingSceneAssets && <LoadStatusList floating />}
      <LoadingScreen loading={awaitingSceneAssets ? { title: map.name, progress: 0 } : loading ?? (held ? { title: map.name, progress: 1 } : null)} detail={authoring} image={transit?.image ?? map.loadingImage} inLift={!!ride} title={WORLDS[map.world].loop === "ship" ? "USV HORIZON" : WORLDS[map.world].name.toUpperCase()} />
    </div>
  );
}

const PLAIN_ACTOR_SHADOW = { opacity: 1, size: 1 };
const NO_ACTOR_GLOW = { alive: 0, fallen: 0 };
const PROP_THIN = new URLSearchParams(location.search).get("propThin");
function thinProps(m: GameMap): GameMap {
  if (!PROP_THIN || !m.props) return m;
  let i = 0;
  const props = m.props.filter(spec => {
    const kind = PROP_TYPES[spec.prop]?.kind;
    if (kind === "operable") return true;
    switch (PROP_THIN) {
      case "half": return i++ % 2 === 0;
      case "halfFence": return kind !== "fence" || i++ % 2 === 0;
      case "fences": return kind !== "fence";
      case "billboards": return kind !== "billboard" && kind !== "cross";
      case "all": return false;
      default: return true;
    }
  });
  (window as unknown as { __propThin?: unknown }).__propThin = { mode: PROP_THIN, before: m.props.length, after: props.length };
  return { ...m, props };
}
