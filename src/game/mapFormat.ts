import { uidsOf } from "./entityUids";
import { doorStructure } from "./doorStructure";
import { readWindowShots, type WindowShots } from "./windowShots";
import { ACTOR_TYPES } from "./actors";
import type { AdventureCamera } from "./adventureCameraTypes";
import { readCreatureSpawns, type CreatureSpawnSpec } from "./creatureSpawns";
import { hazeOf } from "./haze";
import { readMapPlayMode } from "./mapPlayMode";
import { forceOf } from "./forces";
import { particleTuningOf, type ParticleTuning } from "./particleTuning";
import { DIR_VECTOR } from "./movement";
import { migrateLegacyWindows } from "./legacyWindows";
import { ITEM_TYPES, isSharedPickupId } from "./items";
import { readInteraction, type Interaction } from "./interactions";
import { wallFaceSpans, type WallFacePart } from "./mapGeometry";
import { PROP_TYPES, isSharedPropId } from "./props";
import { parseRoofGroup } from "./roofAutotile";
import { isRoofPieceId } from "./roofPieces";
import { cleanFenceStyle, fenceFormOf, isSide, type FenceStyle } from "./fences";
import { beamOf } from "./beams";
import type { ActorWake, CellType, DecalSpec, Direction, DoorSpec, GameMap, MapLight, MapLinkTarget, PropAnchor, SmokeHarm, StairsDirection, StairsStyle } from "./types";
import { readHarm } from "./emitters";
import { readLinkTarget } from "./mapLinks";
import { readDoorTexture } from "./doorTextures";
import { readDoorSounds, type DoorSounds } from "./doorSounds";
import { readOperable, type OperableSpec } from "./operables";
import { readPropLock, type PropLock } from "./propLocks";
import { readSurfaceAlpha } from "./surfaceAlpha";
import type { Lock, Terminal, Trigger } from "./story";
import { cleanRenderLook, type RenderLook } from "./renderLook";
import { readMapReflections, type MapReflections } from "./mapReflections";
import { readReliefSeamSettings, type ReliefSeamSettings } from "./reliefSeamSettings";
import { cleanLook, type LookSpec } from "./look";
import { cleanSkyGradient, type SkyGradient } from "./skyGradient";
import { readHorizonBand, type HorizonBand } from "./horizonBand";
import { worldOfMap } from "./worlds";
import { parsePickupMode } from "./pickupMode";
import { PUDDLE_PROP, readPuddleRipple, type PuddleRipple } from "./puddle";
import { readSounds, type SoundSpec } from "./sounds";
import { readZones, type AcousticZone } from "./acousticZones";
import { readMapMusic, type MapMusic } from "./mapMusic";
import { readMapAudio, type MapAudio } from "./mapAudio";

// Map files (src/maps/*.json): a character grid for the cells plus optional
// per-cell layers, each its own character grid with a legend. Characters
// missing from a legend (like ".") take the layer's default.
//
//   layout        W = wall, . = floor, D = door
//   floor         floor height (default 0)
//   ceiling       ceiling height (default: floor + 1)
//   floorTexture  floor texture set (default: "default", or the renderer's)
//   wallTexture   texture set of the walls around the cell (default: the
//                 renderer's mix)
//   ceilingTexture  texture set of the ceiling (default: the renderer's)
//   vacuum        1 marks a room that starts airless
//
// `ladders` stand in a cell against its wall toward a higher neighbor;
// `bridges` span a cell at a height along an axis; `lights` add ceiling
// lights; `props` stand in cells.
//
// Heights are in wall heights (1 = one wall panel), multiples of 0.25.

interface LayerFile<T> {
  legend: Record<string, T>;
  default?: T;
  rows: string[];
}

// "deck2-engineering" -> "Deck2 engineering": the place of a map that has none
export function prettifyId(id: string): string {
  const s = id.replace(/[-_]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export interface MapFile extends MapReflections, ReliefSeamSettings {
  name: string;
  // the place the map is in (a town, a forest, a ship); optional: older maps
  // use their id, prettified
  place?: string;
  // show the "Place - Name" caption on entering (default: on when `place` is set)
  showTitle?: boolean;
  // deck number (lower = higher up the ship)
  deck: number;
  horizonBand?: HorizonBand;
  // default texture sets for the deck (see GameMap.textures)
  textures?: {
    [slot: string]: string | SkyGradient | undefined;
    wall?: string;
    accent?: string;
    sky?: string;
    // a vertical colour ramp instead of a sky image (bad colours are dropped in parseMap)
    skyGradient?: SkyGradient;
    floor?: string;
    ceiling?: string;
    door?: string;
    liftDoor?: string;
    doorFrame?: string;
  };
  labelColor?: string;
  lightColor?: string;
  // the deck's accent hue (see GameMap.accent)
  accent?: { hue: number; range?: number };
  // how the deck is drawn, if not the viewer's defaults: its baked light's
  // samples per cell (few: softer, light spilling to the cells around; many:
  // sharper shadows, lightmap-like) and its walls' relief depth (world units)
  lightGridDensity?: number;
  // the baked light's ambient part from a coarser grid of its own (samples
  // per cell): a lit room's light spreads into the cells around it, while
  // the main part keeps lightGridDensity's sharp shadows; unset: one grid
  lightGridAmbient?: number;
  reliefDepth?: number;
  // render values saved with the deck: material, AO, relief, wall height,
  // ambient light... (see renderLook.ts)
  render?: RenderLook;
  // the deck's colour look (see look.ts); cleaned in parseMap
  look?: LookSpec;
  start: { x: number; y: number; facing: Direction };
  layout: string[];
  vacuum?: boolean;
  airSupply?: boolean;
  windowShots?: WindowShots;
  layers?: {
    vacuum?: LayerFile<number>;
    floor?: LayerFile<number>;
    ceiling?: LayerFile<number>;
    floorTexture?: LayerFile<string>;
    wallTexture?: LayerFile<string>;
    ceilingTexture?: LayerFile<string>;
  };
  doors?: {
    type?: string;
    interaction?: Interaction;
    x: number;
    y: number;
    kind: DoorSpec["kind"];
    facing: Direction;
    label?: string;
    labelVertical?: boolean;
    // where in the cell it stands (see DoorSpec.offset)
    offset?: number;
    // its own leaf / frame texture set ids (see DoorSpec.leafTexture)
    leafTexture?: string;
    frameTexture?: string;
    // its own sounds (see DoorSpec.sounds)
    sounds?: DoorSounds;
    chance?: number;
    lock?: Lock;
    mechanismOnly?: boolean;
    id?: string;
    with?: string;
    without?: string;
  }[];
  // The open cell and its side identify a solid wall, riser or header.
  // The texture overrides the cell's wallTexture on that side.
  // (with `level`: only the panel of that storey - see wallLevels.ts; without: the whole side)
  faceTextures?: { x: number; y: number; face: Direction; texture: string; level?: number }[];
  // ways off the ship (see ExitSpec); with a `to`, a gate to another map:
  //   { "x": 5, "y": 0, "name": "North gate", "to": { "map": "forest", "arrival": "Town road" } }
  // `arrival` is a gate's name or a cell { x, y }; `facing` and `loadingImage` are optional too
  exits?: { x: number; y: number; name?: string; to?: MapLinkTarget }[];
  // stairs up or down to another map (see StairsSpec); `to` as for an exit's, without it they go nowhere yet:
  //   { "x": 3, "y": 2, "direction": "up", "style"?: "spiral", "name"?: "Tower stairs", "to": { "map": "tower-1" } }
  stairs?: { x: number; y: number; direction: StairsDirection; style?: StairsStyle; name?: string; to?: MapLinkTarget }[];
  // a shared still image's id: the loading screen of this map shows it
  loadingImage?: string;
  // how loose items are picked up here, over the player's choice and the world's default (see
  // pickupMode.ts): "auto" - stepping onto an item takes it; "click" - only a click or Use does
  pickup?: "auto" | "click";
  // the cells where the crew mustn't be (see GameMap.restricted)
  restricted?: [number, number][];
  timeOfDay?: GameMap["timeOfDay"];
  playMode?: string;
  weather?: GameMap["weather"];
  lightning?: GameMap["lightning"];
  // smoke emitters (see SmokeSpec)
  smokes?: (ParticleTuning & {
    effect?: import("./types").AmbientEffect;
    beam?: Partial<import("./beams").BeamSpec>;
    force?: Partial<import("./forces").ForceSpec>;
    haze?: Partial<import("./haze").HazeSpec>;
    mistStyle?: "standing" | "ground";
    spread?: number;
    height?: number;
    sprite?: string;
    x: number;
    y: number;
    pos: [number, number, number];
    density?: number;
    size?: number;
    color?: string;
    blow?: { speed: number; yaw: number; pitch?: number };
    fire?: boolean;
    lightColor?: string;
    lightIntensity?: number;
    lightReach?: number;
    petals?: boolean;
    decorative?: boolean;
    opacity?: number;
    opacityDark?: number;
    chance?: number;
    // inactive until switched on / what it does to the crew in its smoke (see SmokeSpec)
    active?: boolean;
    harm?: SmokeHarm;
    id?: string;
    with?: string;
    without?: string;
  })[];
  // loot lying about (see MapItem)
  items?: {
    interaction?: Interaction;
    item: string;
    x: number;
    y: number;
    count?: number;
    offset?: [number, number];
    elevation?: number;
    chance?: number;
    // a story item (see MapItem)
    name?: string;
    sets?: string;
    // appears when an operable `item` target reveals it (see MapItem.dormant)
    dormant?: boolean;
    id?: string;
    // its lasting identity, where its place in the list does not tell it (see entityUids.ts); not for writing by hand
    uid?: string;
    with?: string;
    without?: string;
  }[];
  // the deck's story (see story.ts): terminals by id, and triggers
  terminals?: Record<string, Terminal>;
  triggers?: Trigger[];
  cameras?: AdventureCamera[];
  // walls left to chance (see ChanceWall): their cells are walls in the
  // layout
  chanceWalls?: { x: number; y: number; chance?: number; id?: string; with?: string; without?: string }[];
  // x, y: the cabin; button: the wall its button decal is on; to: map id
  lifts?: { x: number; y: number; button: Direction; to: string }[];
  // x, y: the lower cell; wall: its side toward the higher one
  ladders?: { x: number; y: number; wall: Direction }[];
  bridges?: { x: number; y: number; height: number; axis: "NS" | "EW" }[];
  lights?: MapLight[];
  // generated sounds in cells (see SoundSpec); read and cleaned by parseMap
  sounds?: SoundSpec[];
  // the deck's background music (see mapMusic.ts); read and cleaned by parseMap
  music?: MapMusic;
  creatures?: CreatureSpawnSpec[];
  // sound zones: areas with their own echo (see acousticZones.ts); read and cleaned by parseMap
  acoustics?: AcousticZone[];
  audio?: MapAudio;
  // at: where in the cell (default "center"); rotation: degrees
  props?: {
    interaction?: Interaction;
    ripple?: PuddleRipple;
    prop: string;
    x: number;
    y: number;
    at?: PropAnchor;
    rotation?: number;
    offset?: [number, number];
    elevation?: number;
    scale?: number;
    alphaBlend?: boolean;
    opacity?: number;
    chance?: number;
    chanceMul?: number;
    texture?: string;
    loot?: { item: string; count: number }[];
    // roof autotile (see PropSpec.auto)
    auto?: string;
    detached?: boolean;
    // fence and block pieces (see PropSpec.fence)
    fence?: FenceStyle;
    // a lever, button, plate, trap cell or wall trap's targets and settings (see operables.ts)
    operable?: OperableSpec;
    // a lock on a container, lever or button: shut until the party has its key (see propLocks.ts)
    lock?: PropLock;
    id?: string;
    uid?: string;
    with?: string;
    without?: string;
  }[];
  // patrol: the cells it walks between ([x, y] each), starting with the first
  actors?: {
    actor: string;
    x: number;
    y: number;
    facing?: Direction;
    patrol?: [number, number][];
    chance?: number;
    wake?: ActorWake;
    friendly?: boolean;
    dialogue?: { library: string; entry: string };
    portrait?: string;
    shop?: string;
    greeting?: string;
    // appears when an operable `spawn` target brings it in (see ActorSpec.dormant)
    dormant?: boolean;
    // see ActorSpec.attachOff
    attachOff?: string[];
    id?: string;
    uid?: string;
    with?: string;
    without?: string;
  }[];
  wallInteractions?: { x: number; y: number; side: Direction; part?: WallFacePart; interaction: Interaction }[];
  decals?: {
    interaction?: Interaction;
    decal: string;
    x: number;
    y: number;
    surface: DecalSpec["surface"];
    px: number;
    py: number;
    rotation?: number;
    scale?: number;
    alphaBlend?: boolean;
    opacity?: number;
    action?: string;
    // a painted lever / button that works (see PropSpec.operable; `kind` says which)
    operable?: OperableSpec;
    chance?: number;
    id?: string;
    with?: string;
    without?: string;
  }[];
}

const HEIGHT_STEP = 0.25;

// a layer's value per cell (undefined = the layer's default, or unset)
function readLayer<T>(layer: LayerFile<T> | undefined, width: number, height: number, name: string, onValue?: (value: T | undefined) => void) {
  const grid: (T | undefined)[][] = [];
  for (let y = 0; y < height; y++) {
    const row = layer?.rows[y] ?? "";
    if (layer && row.length !== width) throw new Error(`map layer "${name}" row ${y} isn't ${width} wide`);
    grid.push(Array.from({ length: width }, (_, x) => {
      const value = layer?.legend[row[x]] ?? layer?.default;
      onValue?.(value);
      return value;
    }));
  }
  return grid;
}

function checkHeight(value: number, what: string) {
  if (Math.abs(value / HEIGHT_STEP - Math.round(value / HEIGHT_STEP)) > 1e-6) {
    throw new Error(`${what} ${value} isn't a multiple of ${HEIGHT_STEP}`);
  }
}

// the map's sounds that are sounds (see readSound) and in the map; none: left out of the map altogether
function soundsIn(raw: unknown, cells: CellType[][]): SoundSpec[] | undefined {
  const sounds = readSounds(raw).filter((s) => cells[s.y]?.[s.x] !== undefined);
  return sounds.length ? sounds : undefined;
}

// ActorSpec.attachOff: attachment ids (strings, no repeats); none or empty - unset
function readAttachOff(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return;
  const ids = [...new Set(raw.filter((id): id is string => typeof id === "string" && id.trim().length > 0))];
  return ids.length ? ids : undefined;
}

export function readMapCreatures(raw: unknown) {
  return readCreatureSpawns(raw, actor => Object.hasOwn(ACTOR_TYPES, actor));
}

export function parseMap(id: string, source: MapFile): GameMap {
  const file = migrateLegacyWindows(source);
  const height = file.layout.length;
  const width = file.layout[0]?.length ?? 0;
  const cells = file.layout.map((row, y) => {
    if (row.length !== width) throw new Error(`map row ${y} isn't ${width} wide`);
    return row.split("").map((char): CellType => (char === "W" ? "wall" : char === "D" ? "door" : "floor"));
  });
  for (const w of file.chanceWalls ?? []) {
    if (!cells[w.y]?.[w.x]) throw new Error(`chance wall at ${w.x},${w.y} is off the map`);
    cells[w.y][w.x] = "wall";
  }

  const vacuum = file.layers?.vacuum && readLayer(file.layers.vacuum, width, height, "vacuum");
  const floors = readLayer(file.layers?.floor, width, height, "floor");
  const ceilings = readLayer(file.layers?.ceiling, width, height, "ceiling");
  const floorHeights = floors.map((row) => row.map((f) => f ?? 0));
  const ceilingHeights = ceilings.map((row, y) =>
    row.map((c, x) => {
      const floor = floorHeights[y][x];
      // a door's frame is one panel tall: its cell can't be taller
      if (cells[y][x] === "door") return floor + 1;
      return c ?? floor + 1;
    }),
  );
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (cells[y][x] === "wall") continue;
      checkHeight(floorHeights[y][x], `floor at ${x},${y}`);
      checkHeight(ceilingHeights[y][x], `ceiling at ${x},${y}`);
      if (ceilingHeights[y][x] <= floorHeights[y][x]) throw new Error(`ceiling at ${x},${y} isn't above its floor`);
    }
  }

  const ladders = (file.ladders ?? []).map((l) => {
    const v = DIR_VECTOR[l.wall];
    const top = { x: l.x + v.x, y: l.y + v.y };
    const open = (x: number, y: number) => cells[y]?.[x] !== undefined && cells[y][x] !== "wall";
    if (!open(l.x, l.y) || !open(top.x, top.y) || floorHeights[top.y][top.x] <= floorHeights[l.y][l.x]) {
      throw new Error(`ladder at ${l.x},${l.y} ${l.wall} doesn't lead up to a higher floor`);
    }
    return { cell: { x: l.x, y: l.y }, wall: l.wall };
  });

  const bridges = (file.bridges ?? []).map((b) => {
    const at = `bridge at ${b.x},${b.y}`;
    if (cells[b.y]?.[b.x] !== "floor") throw new Error(`${at} isn't in a floor cell`);
    checkHeight(b.height, at);
    if (b.height <= floorHeights[b.y][b.x] || b.height >= ceilingHeights[b.y][b.x]) {
      throw new Error(`${at} isn't between the cell's floor and ceiling`);
    }
    return { cell: { x: b.x, y: b.y }, height: b.height, axis: b.axis };
  });

  const floorTextures = readLayer(file.layers?.floorTexture, width, height, "floorTexture");
  const wallTextures = readLayer(file.layers?.wallTexture, width, height, "wallTexture");
  let hasOpenSky = false;
  const ceilingTextures = readLayer(file.layers?.ceilingTexture, width, height, "ceilingTexture", value => {
    if ((value ?? file.textures?.ceiling) === "sky") hasOpenSky = true;
  });
  // (stale entries - a cell turned into wall, a bad side - are ignored, not errors)
  const faceTextures = new Map<string, string>();
  const faceLevels: NonNullable<GameMap["faceLevels"]> = [];
  for (const f of file.faceTextures ?? []) {
    if (!DIR_VECTOR[f.face] || !f.texture) continue;
    if (f.level === undefined) faceTextures.set(`${f.x},${f.y},${f.face}`, f.texture);
    else if (Number.isInteger(f.level)) faceLevels.push({ x: f.x, y: f.y, face: f.face, level: f.level, texture: f.texture });
  }
  const levelTextures = new Map(faceLevels.map((f) => [`${f.x},${f.y},${f.face},${f.level}`, f.texture]));
  const gradient = cleanSkyGradient(file.textures?.skyGradient);
  const textures = file.textures ? { ...file.textures, skyGradient: gradient } : undefined;
  if (textures && !gradient) delete textures.skyGradient;

  const uids = { props: uidsOf(file.props ?? []), items: uidsOf(file.items ?? []), actors: uidsOf(file.actors ?? []) };
  return {
    id,
    deck: file.deck,
    textures,
    horizonBand: readHorizonBand(file.horizonBand),
    labelColor: file.labelColor,
    lightColor: file.lightColor,
    accent: file.accent,
    lightGridDensity: file.lightGridDensity,
    lightGridAmbient: file.lightGridAmbient,
    reliefDepth: file.reliefDepth,
    ...readReliefSeamSettings(file),
    render: cleanRenderLook(file.render),
    playMode: readMapPlayMode(file.playMode),
    ...readMapReflections(file),
    look: cleanLook(file.look),
    name: file.name,
    place: file.place?.trim() || prettifyId(id),
    hasPlace: !!file.place?.trim(),
    showTitle: file.showTitle ?? !!file.place?.trim(),
    world: worldOfMap(id),
    width,
    height,
    cells,
    start: { cell: { x: file.start.x, y: file.start.y }, facing: file.start.facing },
    floorHeights,
    ceilingHeights,
    floorAt: file.layers?.floorTexture ? (x, y) => floorTextures[y]?.[x] ?? "" : undefined,
    wallTextureAt: (x, y) => wallTextures[y]?.[x],
    faceTextureAt: faceTextures.size ? (x, y, side) => faceTextures.get(`${x},${y},${side}`) : undefined,
    ...(faceLevels.length ? { faceLevels, faceLevelTextureAt: (x: number, y: number, side: Direction, level: number) => levelTextures.get(`${x},${y},${side},${level}`) } : {}),
    ceilingTextureAt: (x, y) => ceilingTextures[y]?.[x],
    hasOpenSky,
    doors: (file.doors ?? []).map((d) => ({
      type: typeof d.type === "string" ? d.type : undefined,
      interaction: readInteraction(d.interaction),
      cell: { x: d.x, y: d.y },
      kind: d.kind,
      facing: d.facing,
      label: d.label,
      labelVertical: d.labelVertical,
      offset: d.offset,
      leafTexture: readDoorTexture(d.leafTexture),
      frameTexture: readDoorTexture(d.frameTexture),
      sounds: readDoorSounds(d.sounds),
      chance: d.chance,
      lock: d.lock,
      ...(d.mechanismOnly === true ? { mechanismOnly: true } : {}),
      id: d.id,
      with: d.with,
      without: d.without,
    })),
    terminals: file.terminals,
    triggers: file.triggers,
    cameras: file.cameras,
    vacuum: file.vacuum === true,
    airSupply: file.airSupply === true,
    windowShots: worldOfMap(id) === "scifi" ? readWindowShots(file.windowShots) : undefined,
    vacuumAt: vacuum ? (x, y) => vacuum[y]?.[x] === 1 : undefined,
    restricted: (file.restricted ?? []).map(([x, y]) => ({ x, y })),
    chanceWalls: (file.chanceWalls ?? []).map((w) => ({ cell: { x: w.x, y: w.y }, chance: w.chance, id: w.id, with: w.with, without: w.without })),
    ladders,
    bridges,
    lights: (file.lights ?? []).map((l) => ({ ...l })),
    sounds: soundsIn(file.sounds, cells),
    music: readMapMusic(file.music),
    creatures: readMapCreatures(file.creatures),
    acoustics: readZones(file.acoustics, cells),
    audio: readMapAudio(file.audio),
    structureKey: JSON.stringify({
      ...file,
      // the cleaned sky spec: a bad colour must not rebuild the scene differently
      textures,
      horizonBand: undefined,
      lights: undefined,
      lightGridDensity: undefined,
      lightGridAmbient: undefined,
      smokes: undefined,
      // (a sound is heard, not built: the audio system takes a change in place)
      sounds: undefined,
      // (the map's music is heard, not built)
      music: undefined,
      // (the sound zones are heard, not built, too)
      acoustics: undefined,
      audio: undefined,
      timeOfDay: undefined,
      playMode: undefined,
      weather: undefined,
      // (the flashes' directions are baked: the viewport rebakes on its own, see GameViewport)
      lightning: undefined,
      actors: undefined,
      creatures: undefined,
      terminals: undefined,
      triggers: undefined,
      cameras: undefined,
      accent: undefined,
      restricted: undefined,
      vacuum: undefined,
      airSupply: undefined,
      windowShots: undefined,
      layers: file.layers && { ...file.layers, vacuum: undefined },
      // (redone in place by the viewport - see applyLightsRef)
      decals: undefined,
      props: undefined,
      wallInteractions: undefined,
      // (a door's look is changed on the door alone, its sounds are heard: neither rebuilds the scene)
      doors: file.doors?.map(doorStructure),
      items: undefined,
      render: undefined,
      roomReflections: undefined,
      surfaceSsr: undefined,
      // (the colour look is a pass over the finished picture: no scene change)
      look: undefined,
      // (only where an exit's plate stands, and whether it's a gate, matters to the scene - not its name or target)
      exits: file.exits?.map(({ x, y, to }) => ({ x, y, gate: !!readLinkTarget(to) })),
      // (a staircase's plate: where it is and how it looks)
      stairs: file.stairs?.map(({ x, y, direction, style }) => ({ x, y, direction, style })),
      loadingImage: undefined,
      pickup: undefined,
    }),
    props: (file.props ?? []).map((p, index) => {
      if (!Object.hasOwn(PROP_TYPES, p.prop) && !isSharedPropId(p.prop)) {
        throw new Error(`prop at ${p.x},${p.y}: unknown prop "${p.prop}"`);
      }
      if (cells[p.y]?.[p.x] !== "floor") throw new Error(`prop at ${p.x},${p.y} isn't in a floor cell`);
      if (p.auto !== undefined) {
        if (!parseRoofGroup(p.auto)) throw new Error(`prop at ${p.x},${p.y}: "${String(p.auto)}" isn't a roof group (<slope|flat|bent|pyramid|pyramidcell|gable>-<number>)`);
        if (!isRoofPieceId(p.prop)) throw new Error(`prop at ${p.x},${p.y}: a roof group's piece must be a roof prop, not "${p.prop}"`);
      }
      const form = fenceFormOf(p.prop);
      if (p.fence !== undefined && !form) throw new Error(`prop at ${p.x},${p.y}: "${p.prop}" is no fence piece, it has no fence settings`);
      if (p.fence !== undefined && (typeof p.fence !== "object" || p.fence === null || Array.isArray(p.fence))) throw new Error(`prop at ${p.x},${p.y}: fence settings must be an object`);
      if (form === "edge" && !isSide(p.at)) throw new Error(`prop at ${p.x},${p.y}: a fence_edge needs the side of its cell it stands on (at: N, E, S or W)`);
      return {
        prop: p.prop,
        ...readSurfaceAlpha(p),
        ripple: p.prop === PUDDLE_PROP ? readPuddleRipple(p.ripple) : undefined,
        interaction: readInteraction(p.interaction),
        cell: { x: p.x, y: p.y },
        at: p.at ?? "center",
        rotation: p.rotation,
        offset: p.offset,
        elevation: p.elevation,
        scale: p.scale,
        chance: p.chance,
        chanceMul: typeof p.chanceMul === "number" && Number.isFinite(p.chanceMul)
          ? Math.max(0, Math.min(4, p.chanceMul)) : undefined,
        texture: p.texture,
        loot: p.loot,
        auto: p.auto,
        detached: p.detached,
        fence: cleanFenceStyle(p.fence),
        operable: readOperable(p.operable),
        lock: readPropLock(p.lock),
        uid: uids.props[index],
        id: p.id,
        with: p.with,
        without: p.without,
      };
    }),
    exits: (file.exits ?? []).map((e) => {
      if (cells[e.y]?.[e.x] !== "floor") throw new Error(`exit at ${e.x},${e.y} isn't in a floor cell`);
      const to = readLinkTarget(e.to);
      return { cell: { x: e.x, y: e.y }, name: e.name, ...(to ? { to } : {}) };
    }),
    stairs: (file.stairs ?? []).map((s) => {
      const at = `stairs at ${s.x},${s.y}`;
      if (cells[s.y]?.[s.x] !== "floor") throw new Error(`${at} isn't in a floor cell`);
      if (s.direction !== "up" && s.direction !== "down") throw new Error(`${at}: direction must be "up" or "down"`);
      const to = readLinkTarget(s.to);
      return {
        cell: { x: s.x, y: s.y },
        direction: s.direction,
        ...(s.style === "spiral" ? { style: "spiral" as const } : {}),
        name: s.name,
        ...(to ? { to } : {}),
      };
    }),
    loadingImage: typeof file.loadingImage === "string" && file.loadingImage ? file.loadingImage : undefined,
    pickup: parsePickupMode(file.pickup),
    timeOfDay: file.timeOfDay === "day" || file.timeOfDay === "dusk" || file.timeOfDay === "night"
      ? file.timeOfDay : undefined,
    lightning: readLightning(file.lightning),
    weather: file.weather ? { ...file.weather, wetness: Math.max(0, Math.min(1, file.weather.wetness ?? (file.weather.type === "rain" ? 0.6 : 0))), snowCover: Math.max(0, Math.min(1, file.weather.snowCover ?? 0.6)), intensity: Math.max(0, Math.min(2, file.weather.intensity ?? 1)) } : undefined,
    smokes: (file.smokes ?? []).map((s) => {
      if (cells[s.y]?.[s.x] === undefined || cells[s.y][s.x] === "wall") throw new Error(`smoke at ${s.x},${s.y} isn't in a walkable cell`);
      return {
        cell: { x: s.x, y: s.y },
        pos: s.pos,
        density: s.density,
        size: s.size,
        color: s.color,
        blow: s.blow,
        beam: s.effect === "beam" ? beamOf(s.beam) : undefined,
        force: s.effect === "force" ? forceOf(s.force) : undefined,
        haze: s.effect === "haze" ? hazeOf(s.haze) : undefined,
        ...particleTuningOf(s),
        effect: s.effect === "mist" && s.mistStyle === "ground" ? "groundfog" : s.effect ?? (s.petals ? "motes" : s.fire ? "fire" : "smoke"),
        spread: s.spread === undefined ? undefined : Math.max(.25, Math.min(12, s.spread)),
        height: s.height === undefined ? undefined : Math.max(.05, Math.min(2, s.height)),
        mistStyle: s.mistStyle,
        sprite: s.sprite,
        fire: s.effect ? s.effect === "fire" : s.fire,
        lightColor: typeof s.lightColor === "string" && /^#[0-9a-f]{6}$/i.test(s.lightColor) ? s.lightColor : undefined,
        lightIntensity: typeof s.lightIntensity === "number" && Number.isFinite(s.lightIntensity) ? Math.max(0, Math.min(3, s.lightIntensity)) : undefined,
        lightReach: typeof s.lightReach === "number" && Number.isFinite(s.lightReach) ? Math.max(0.2, Math.min(3, s.lightReach)) : undefined,
        decorative: s.decorative,
        opacity: s.opacity === undefined ? undefined : Math.max(0.05, Math.min(1.5, s.opacity)),
        opacityDark: s.opacityDark === undefined ? undefined : Math.max(0, Math.min(1, s.opacityDark)),
        chance: s.chance,
        active: s.active === false ? false : undefined,
        harm: readHarm(s.harm),
        id: s.id,
        with: s.with,
        without: s.without,
      };
    }),
    items: (file.items ?? []).map((it, index) => {
      if (!Object.hasOwn(ITEM_TYPES, it.item) && !isSharedPickupId(it.item)) {
        throw new Error(`item at ${it.x},${it.y}: unknown item "${it.item}"`);
      }
      if (cells[it.y]?.[it.x] !== "floor") throw new Error(`item at ${it.x},${it.y} isn't in a floor cell`);
      return {
        item: it.item,
        interaction: readInteraction(it.interaction),
        cell: { x: it.x, y: it.y },
        count: it.count,
        offset: it.offset,
        elevation: it.elevation,
        chance: it.chance,
        name: it.name,
        sets: it.sets,
        dormant: it.dormant === true ? true : undefined,
        uid: uids.items[index],
        id: it.id,
        with: it.with,
        without: it.without,
      };
    }),
    actors: (file.actors ?? []).map((a, index) => {
      for (const [x, y] of [[a.x, a.y], ...(a.patrol ?? [])]) {
        if (cells[y]?.[x] !== "floor") throw new Error(`actor ${a.actor}: ${x},${y} isn't a floor cell`);
      }
      return {
        actor: a.actor,
        cell: { x: a.x, y: a.y },
        facing: a.facing ?? "S",
        patrol: (a.patrol ?? []).map(([x, y]) => ({ x, y })),
        chance: a.chance,
        wake: a.wake,
        friendly: typeof a.friendly === "boolean" ? a.friendly : undefined,
        dialogue: a.dialogue && typeof a.dialogue.library === "string" && typeof a.dialogue.entry === "string" && a.dialogue.library
          ? { library: a.dialogue.library, entry: a.dialogue.entry } : undefined,
        portrait: typeof a.portrait === "string" && a.portrait ? a.portrait : undefined,
        shop: typeof a.shop === "string" && a.shop ? a.shop : undefined,
        greeting: typeof a.greeting === "string" && a.greeting.trim() ? a.greeting : undefined,
        dormant: a.dormant === true ? true : undefined,
        attachOff: readAttachOff(a.attachOff),
        uid: uids.actors[index],
        id: a.id,
        with: a.with,
        without: a.without,
      };
    }),
    lifts: (file.lifts ?? []).map((l) => {
      if (cells[l.y]?.[l.x] !== "floor") throw new Error(`lift at ${l.x},${l.y} isn't a floor cell`);
      return { cell: { x: l.x, y: l.y }, button: l.button, to: l.to };
    }),
    wallInteractions: (file.wallInteractions ?? []).flatMap(({ x, y, side, part, interaction }) => {
      const event = readInteraction(interaction);
      if (!event || !cells[y]?.[x] || cells[y][x] === "wall" || !["N", "E", "S", "W"].includes(side)) return [];
      const cell = { x, y };
      // Old records used the same key for a step and a full wall.
      const face = part ?? wallFaceSpans({ width, height, cells, floorHeights, ceilingHeights }, cell, side)[0]?.part;
      return [{ cell, side, part: face, interaction: event }];
    }),
    decals: (file.decals ?? []).map((d) => ({
      ...readSurfaceAlpha(d),
      interaction: readInteraction(d.interaction),
      decal: d.decal,
      cell: { x: d.x, y: d.y },
      surface: d.surface,
      x: d.px,
      y: d.py,
      rotation: d.rotation,
      scale: d.scale,
      action: d.action,
      operable: readOperable(d.operable),
      chance: d.chance,
      id: d.id,
      with: d.with,
      without: d.without,
    })),
  };
}

// the map's lightning, cleaned: a known frequency, and four finite directions (or none)
export function readLightning(raw: unknown): GameMap["lightning"] {
  if (!raw || typeof raw !== "object") return undefined;
  const { frequency, directions, brightness } = raw as { frequency?: unknown; directions?: unknown; brightness?: unknown };
  const bright = typeof brightness === "number" && Number.isFinite(brightness) && brightness !== 1 ? Math.max(0.25, Math.min(4, brightness)) : undefined;
  const f = frequency === "rare" || frequency === "frequent" ? frequency : undefined;
  const dirs = Array.isArray(directions) && directions.length === 4 && directions.every((d) =>
    Array.isArray(d) && d.length === 2 && d.every((v) => typeof v === "number" && Number.isFinite(v)))
    ? (directions as [number, number][]).map(([az, el]) => [((az % 360) + 360) % 360, Math.max(5, Math.min(90, el))] as [number, number])
    : undefined;
  return f || dirs || bright ? { ...(f && { frequency: f }), ...(dirs && { directions: dirs }), ...(bright && { brightness: bright }) } : undefined;
}
