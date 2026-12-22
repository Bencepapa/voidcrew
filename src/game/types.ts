import type { WindowShots } from "./windowShots";
import type { CreatureSpawnSpec } from "./creatureSpawns";
import type { AdventureCamera } from "./adventureCameraTypes";
import type { HazeSpec } from "./haze";
import type { ForceSpec } from "./forces";
import type { ParticleTuning } from "./particleTuning";
import type { BeamSpec } from "./beams";
import type { Lock, Terminal, Trigger } from "./story";
import type { RenderLook } from "./renderLook";
import type { MapReflections } from "./mapReflections";
import type { ReliefSeamSettings } from "./reliefSeamSettings";
import type { LookSpec } from "./look";
import type { WorldId } from "./worlds";
import type { Interaction, WallInteractionTarget } from "./interactions";
import type { FenceStyle } from "./fences";
import type { OperableSpec } from "./operables";
import type { PropLock } from "./propLocks";
import type { SkyGradient } from "./skyGradient";
import type { HorizonBand } from "./horizonBand";
import type { SoundSpec } from "./sounds";
import type { MapMusic } from "./mapMusic";
import type { MapAudio } from "./mapAudio";
import type { AcousticZone } from "./acousticZones";
import type { PuddleRipple } from "./puddle";
import type { SurfaceAlpha } from "./surfaceAlpha";
import type { DoorSounds } from "./doorSounds";

export type Direction = "N" | "E" | "S" | "W";

export interface Vec2 {
  x: number;
  y: number;
}

export type CellType = "floor" | "wall" | "door";

export interface MapCell {
  type: CellType;
}

export interface GameMap extends MapReflections, ReliefSeamSettings {
  // the map file's name (src/maps/<id>.json)
  id: string;
  // deck number: lower decks are higher up the ship (deck 1 above deck 2)
  deck: number;
  width: number;
  height: number;
  cells: CellType[][];
  name: string;
  // the place it is in ("Mualdeb"; the name is then a level, quarter or
  // building of it). Maps without one in their file get their id, prettified.
  place: string;
  // whether the place was written in the file (not the id fallback)
  hasPlace: boolean;
  // show the "Place - Name" caption on entering (default: when it has a place)
  showTitle: boolean;
  // the world it belongs to (its folder under src/maps/, see worlds.ts)
  world: WorldId;
  // where the player arrives
  start: { cell: Vec2; facing: Direction };
  // per cell, in wall heights (1 = one wall panel), multiples of 0.25: the
  // floor's level and the ceiling's. Unused for wall cells.
  floorHeights: number[][];
  ceilingHeights: number[][];
  // floor texture set of a walkable cell (a renderer texture set id);
  // omitted = the renderer's default floor
  floorAt?: (x: number, y: number) => string;
  // wall texture set for the walls around a walkable cell (a renderer
  // texture set id); omitted = the renderer's default wall mix
  wallTextureAt?: (x: number, y: number) => string | undefined;
  // texture set of one step face (a "riser": a neighbour's higher floor) or
  // header (a neighbour's lower ceiling) of a walkable cell, seen from that
  // cell toward `side` - over wallTextureAt. Undefined = the cell's own wall
  // set. Never applies to a face against a wall cell.
  faceTextureAt?: (x: number, y: number, side: Direction) => string | undefined;
  // textures of single storeys of a face: they come before faceTextureAt (see wallLevels.ts)
  faceLevels?: { x: number; y: number; face: Direction; level: number; texture: string }[];
  faceLevelTextureAt?: (x: number, y: number, side: Direction, level: number) => string | undefined;
  // ceiling texture set of a walkable cell; omitted = the renderer's choice
  ceilingTextureAt?: (x: number, y: number) => string | undefined;
  hasOpenSky?: boolean;
  // the deck's own look: its default texture sets (renderer ids) - any
  // omitted falls back to the renderer's settings
  horizonBand?: Required<HorizonBand>;
  textures?: {
    // extra deck-specific keys are kept; the ones the renderer reads are typed below
    [slot: string]: string | SkyGradient | undefined;
    wall?: string;
    // a second wall set, mixed in on a share of the walls (render.accentRatio)
    accent?: string;
    // the sky image of an open-air deck: a file name in public/skies/ (without
    // .png) - none: the generated starry sky. A gradient, when set, wins over it.
    sky?: string;
    // a vertical colour ramp instead of a sky image (no file to load)
    skyGradient?: SkyGradient;
    floor?: string;
    ceiling?: string;
    door?: string;
    liftDoor?: string;
    doorFrame?: string;
  };
  // the paint of the deck's door labels and numbers (hex, e.g. "#1f8f45")
  labelColor?: string;
  // the deck's ceiling lights (hex, e.g. "#ffd08a"); default a neutral warm white
  lightColor?: string;
  // the deck's accent: the hue (degrees: 0 red, 120 green, 215 blue) its
  // textures' trim is painted in, and how far either side still counts - a
  // ship's livery turns it (see render/accent.ts, variation.ts accentOf)
  accent?: { hue: number; range?: number };
  // how the deck is drawn, if not the viewer's defaults: its baked light's
  // samples per cell (few: softer, light spilling to the cells around; many:
  // sharper shadows, lightmap-like) and its walls' relief depth (world units) - see MapFile
  lightGridDensity?: number;
  // the baked light's ambient part from a coarser grid of its own (samples
  // per cell): a lit room's light spreads into the cells around it, while
  // the main part keeps lightGridDensity's sharp shadows; unset: one grid
  lightGridAmbient?: number;
  reliefDepth?: number;
  // the deck's render values (see renderLook.ts)
  render?: RenderLook;
  // the deck's colour look (see look.ts); undefined: its world's default, if any
  look?: LookSpec;
  decals?: DecalSpec[];
  // door cells that aren't plain standard doors
  doors?: DoorSpec[];
  ladders?: LadderSpec[];
  bridges?: BridgeSpec[];
  // the deck's lights, all placed (see the editor's Light tool)
  lights?: MapLight[];
  // everything about the map but its lights, baked light density, smoke and
  // robots (see parseMap): two versions with the same key differ only in
  // those, which the renderer can change without rebuilding the deck
  structureKey?: string;
  // walls left to chance (in the full map: walls)
  chanceWalls?: ChanceWall[];
  lifts?: LiftSpec[];
  props?: PropSpec[];
  // loot lying about
  items?: MapItem[];
  // where the party can leave the ship (see ExitSpec) - or, with a target,
  // go on to another map
  exits?: ExitSpec[];
  // stairs up or down to other maps (see StairsSpec)
  stairs?: StairsSpec[];
  // a picture for the loading screen of this map (a shared still image's id)
  loadingImage?: string;
  // how loose items are picked up on this map, if it says (see pickupMode.ts)
  pickup?: "auto" | "click";
  // where the crew mustn't be (a vault, the bridge, the engine core): a
  // camera or a robot taking it for crew still calls it in here
  restricted?: Vec2[];
  vacuum?: boolean;
  airSupply?: boolean;
  windowShots?: WindowShots;
  vacuumAt?: (x: number, y: number) => boolean;
  // the deck's story (see story.ts): its terminals by id, and its triggers
  terminals?: Record<string, Terminal>;
  triggers?: Trigger[];
  cameras?: AdventureCamera[];
  wallInteractions?: (Omit<WallInteractionTarget, "kind"> & { interaction: Interaction })[];
  // set by the map author (the light alone can't tell sun from moon); unset: day
  timeOfDay?: "day" | "dusk" | "night";
  playMode?: string;
  weather?: Weather;
  // lightning strikes (see render/lightning.ts), independent of the rain: how often, and optionally the four
  // directions the flashes come from (compass degrees, degrees above the horizon); unset: seeded from the map id
  lightning?: LightningSpec;
  smokes?: SmokeSpec[];
  // generated sounds placed in cells (see sounds.ts), cleaned by parseMap; heard in the game, not in the editor
  sounds?: SoundSpec[];
  // the deck's background music (see mapMusic.ts), cleaned by parseMap: one track, heard everywhere on the map
  music?: MapMusic;
  creatures?: CreatureSpawnSpec[];
  // sound zones (see acousticZones.ts), cleaned by parseMap: the listener's zone gives every sound its echo
  acoustics?: AcousticZone[];
  audio?: MapAudio;
  actors?: ActorSpec[];
}

// A moving actor (see actors.ts): where it starts, which way it looks, and
// the cells it patrols between, back and forth (empty: it stays put).
export interface ActorSpec extends Linked, Placed {
  // an actors.ts ACTOR_TYPES name, e.g. "robot1"
  actor: string;
  cell: Vec2;
  facing: Direction;
  patrol: Vec2[];
  // the chance (0..1) it's there in a variation of the deck (see
  // variation.ts); unset: always
  chance?: number;
  // what it does until the ship's alert reaches `level` (see useGameState's
  // alert): unset - it's on guard from the start
  wake?: ActorWake;
  // a friendly one never fights, can't be shot at and wanders near where it
  // starts; with a `dialogue` Use / a click on it opens that (see dialogue.ts)
  friendly?: boolean;
  dialogue?: { library: string; entry: string };
  // a shared still image (purpose "portrait") shown beside what it says
  portrait?: string;
  // its own shop's id (what a parameter-less @shop opens)
  shop?: string;
  // what it says in the simple shop (a friendly NPC with a shop but no dialogue
  // opens the shop directly); empty: a default greeting
  greeting?: string;
  // "appears when triggered": not in the world (not simulated, not drawn, not an enemy of the story) until an operable
  // `spawn` target brings it in (see operables.ts); the map editor shows it faded. Not the same as ActorState.dormant
  // (a robot powered down, waiting for the alert).
  dormant?: boolean;
  // its type's attachments (see actorAttachments.ts) it never carries, by id - e.g. the story's goblin is the
  // only one with the key: the others have it switched off
  attachOff?: string[];
}

// An actor waiting for the ship's alert level (1 suspicious, 2 alert, 3
// lockdown): "dormant" stands powered down; "fooled" goes its rounds taking
// the crew for its own (their fake IDs); "arrive" isn't there yet - then
// comes, and again every `every` seconds while fewer than `max` of it stand
// (reinforcements from a drone bay). A hit wakes a dormant or fooled one.
export interface ActorWake {
  level: 1 | 2 | 3;
  mode: "dormant" | "fooled" | "arrive";
  every?: number;
  max?: number;
}

// A 3D prop (see props.ts) in a walkable cell, pushed toward `at`: a side,
// a corner or the center of the cell.
export type PropAnchor = Direction | "NE" | "NW" | "SE" | "SW" | "center";

// A hand-placed light in a cell: a ceiling lamp, or - given `pos` - a
// free-standing one at that spot (a bulb). Unset values: the deck's lamp
// color, and a ceiling lamp's usual strength and reach.
// How an item left to chance (see variation.ts) depends on others: its own
// name, and another's it's only there with, or only without (e.g. a decal
// only with the crate it's painted on, a red lamp only without the white
// one). Names are free text, one per item across all kinds.
export interface Linked {
  id?: string;
  with?: string;
  without?: string;
}

// what the game remembers of a placed thing is kept by this (see entityUids.ts), whatever happens to the map's list
export interface Placed {
  uid?: string;
}

export interface MapLight extends Linked {
  x: number;
  y: number;
  // "#rrggbb"
  color?: string;
  // from the cell's center and its floor: across (x), up in wall heights,
  // along (z)
  pos?: [number, number, number];
  intensity?: number;
  // how far it reaches (world units)
  range?: number;
  // a free-standing one: its bulb shows in the game too (else only while
  // editing - just the light is there)
  bulb?: boolean;
  // the chance (0..1) it's there in a variation of the deck (see
  // variation.ts); unset: always
  chance?: number;
  // a light that doesn't hold steady (see lightEffects.ts): it isn't baked,
  // a real light serves it
  effect?: LightEffect;
}

// flicker: a failing tube, mostly on; spark: dark, with bursts of sparks;
// pulse: an alarm's slow throb
export type LightEffect = "flicker" | "spark" | "pulse";

export interface PropSpec extends Linked, Placed, SurfaceAlpha {
  interaction?: Interaction;
  ripple?: PuddleRipple;
  // a props.ts PROP_TYPES name, e.g. "crate1"
  prop: string;
  cell: Vec2;
  at: PropAnchor;
  // degrees, clockwise seen from above
  rotation?: number;
  // a nudge from its anchored spot (cells: across, along)
  offset?: [number, number];
  // raised off the floor (wall heights) - on another prop, say
  elevation?: number;
  // bigger or smaller (1: as it is): a pillar only wider, not taller
  scale?: number;
  // the chance (0..1) it's there in a variation of the deck (see
  // variation.ts); unset: always
  chance?: number;
  // multiplies its billboard attachments' chances (see propAttachments.ts); unset: 1
  chanceMul?: number;
  // a texture set to wear instead of its type's (a box's sides - and its
  // top, if there's a <texture>_top set); unset: its type's (a pillar's:
  // the deck's walls, a chamfer's: its cell's, a roof's: the deck's walls -
  // any wall-kind set, a shared one too)
  texture?: string;
  // a container's contents put in by hand (see items.ts; [] : empty);
  // unset: rolled from its type's loot table
  loot?: { item: string; count: number }[];
  // a roof piece the Roof tool laid (see roofAutotile.ts): the id of the roof it
  // belongs to - "<form>-<n>", e.g. "slope-3". The tool works out the piece, its
  // turn and height from the cells of the group, again at every edit; a
  // `detached` one keeps what it was set to (it still counts as part of the roof
  // for its neighbours)
  auto?: string;
  detached?: boolean;
  // a fence or block piece (see fences.ts): its own settings - height, thickness, a top texture, whether it
  // blocks sight, a decoration every few pieces. (An edge fence's side is `at`; a lone mid fence's way is `rotation`.)
  fence?: FenceStyle;
  // a lever, button, plate, trap cell or wall trap: what it works (see operables.ts)
  operable?: OperableSpec;
  // a container, lever or button that stays shut until the party has its key (see propLocks.ts)
  lock?: PropLock;
}

// A smoke emitter (see render/smoke.ts): a leaking pipe, a smouldering
// console - puffs rising from a point, lit by the light around them.
export const AMBIENT_EFFECTS = ["smoke", "fire", "mist", "groundfog", "motes", "petals", "fireflies", "beam", "force", "haze"] as const;
export type AmbientEffect = typeof AMBIENT_EFFECTS[number];
export type LightningFrequency = "off" | "rare" | "frequent";
export interface LightningSpec { frequency?: LightningFrequency; directions?: [azimuth: number, elevation: number][]; /** how bright the flash lights the surfaces, 0.25..4 (default 1) */ brightness?: number }
export interface Weather { wetness?: number; snowCover?: number; type: "rain" | "snow"; intensity?: number; wind?: [number, number]; indoors?: boolean }
export interface SmokeSpec extends Linked, ParticleTuning {
  effect?: AmbientEffect;
  // a placed light shaft ("beam"; see beams.ts)
  beam?: Partial<BeamSpec>;
  // a force field ("force"; see forces.ts)
  force?: Partial<ForceSpec>;
  // heat haze ("haze"; see haze.ts)
  haze?: Partial<HazeSpec>;
  mistStyle?: "standing" | "ground";
  spread?: number;
  height?: number;
  sprite?: string;
  cell: Vec2;
  // from the cell's center and its floor: across, up (wall heights), along
  pos: [number, number, number];
  // how much smoke (default 1), how big its puffs get (default 1), its
  // color ("#rrggbb"; default a light grey - white: steam)
  density?: number;
  size?: number;
  color?: string;
  // blown out (a vent, a burst pipe) instead of just rising: how fast
  // (cells / s - it gets about 0.6 of that far before it slows and rises),
  // which way (degrees: 0 north, 90 east) and how far up from level
  // (degrees: 90 straight up, -90 straight down)
  blow?: { speed: number; yaw: number; pitch?: number };
  // a fire (see fire.ts): flames, dark smoke off them, a flickering light,
  // and its cell burns (its color tints the flames)
  fire?: boolean;
  // a fire's light (see GameViewport's FIRE_LIGHT): its color ("#rrggbb";
  // unset: the flames' own, or the usual fire orange), and its strength and
  // reach as multipliers of the usual ones (unset: 1)
  lightColor?: string;
  lightIntensity?: number;
  lightReach?: number;
  // falling petals (leaves, blossom) instead of smoke: `color` is theirs, `size`
  // and `density` how big and how many, `blow` the wind that carries them
  petals?: boolean;
  // a fire that is only decoration (a torch): flames and light, but it
  // doesn't burn and the actors walk into its cell
  decorative?: boolean;
  // how opaque the puffs are in strong light (1: as drawn; 0.05..1.5), and how much of that is left in weak
  // light (0..1; 0.3 when not given): a smoke lit by a faint lamp and one in daylight can be tuned apart
  opacity?: number;
  opacityDark?: number;
  // the chance (0..1) it's there in a variation (see variation.ts)
  chance?: number;
  // false: inactive until a lever, button or plate switches it on (see emitters.ts); unset: on from the start
  active?: boolean;
  // poison / hot smoke: while it is on, a crewmate within `reach` cells of it is hurt every `every` seconds
  harm?: SmokeHarm;
}

// What an emitter does to the crew standing in its smoke (see emitters.ts): `damage` hit points every `every`
// seconds (default 1), to whoever stands within `reach` steps of it over walkable cells (0..3, default 1), with
// the log line "<name> <label>." (default "chokes on the poison smoke").
export interface SmokeHarm {
  damage: number;
  every?: number;
  reach?: number;
  label?: string;
}

// Where a link between maps (a gate, stairs - see mapLinks.ts) leads: the
// target map's id, where in it the party arrives, and the picture of the
// loading screen shown on the way there.
export interface MapLinkTarget {
  // the target map's id (its file name)
  map: string;
  // where the party arrives in it: the name of one of its gates / stairs, or a
  // cell. Unset: the target's link that leads back to this map, else its start.
  arrival?: string | Vec2;
  // the way the party faces on arriving (unset: toward open ground)
  facing?: Direction;
  // a shared still image (see render/sharedImages.ts) the loading screen shows
  // on the way through this link - over the target map's own (MapFile.loadingImage)
  loadingImage?: string;
}

// A way off the ship - a hangar bay, an airlock, an escape pod: standing in
// its cell, Use ends the run (see useGameState's leaveShip). With a `to` it
// is a gate instead: it takes the party to another map (a city gate, the
// edge of a map) and the run goes on there.
export interface ExitSpec {
  cell: Vec2;
  // for the log and the run's summary, e.g. "Hangar bay"; a gate's name is
  // what another map's link can name as its arrival
  name?: string;
  to?: MapLinkTarget;
}

// A staircase in a floor cell, up or down to another map (see mapLinks.ts):
// stepping onto it, the party walks onto the stair (the view moves ahead and up
// or down - turning, if it is a spiral - as the screen fades out) and arrives
// at the matching stairs of the `to` map. Without a `to` it goes nowhere yet.
export type StairsDirection = "up" | "down";
export type StairsStyle = "straight" | "spiral";
export interface StairsSpec {
  cell: Vec2;
  direction: StairsDirection;
  // unset: straight
  style?: StairsStyle;
  // for the log, and what another map's link can name as its arrival
  name?: string;
  to?: MapLinkTarget;
}

// A loot item lying in a walkable cell (see items.ts): picked up by
// stepping into the cell (or Use from the cell before it).
export interface MapItem extends Linked, Placed {
  interaction?: Interaction;
  item: string;
  cell: Vec2;
  // how many (default 1)
  count?: number;
  // where in the cell (cells from its center: across, along); unset: a
  // spot of its own, scattered
  offset?: [number, number];
  // how high it lies above the cell's floor (wall heights): on a table, a
  // bed, a crate - it's only there with what it lies on (see variation.ts)
  elevation?: number;
  // the chance (0..1) it's there in a variation (see variation.ts)
  chance?: number;
  // a story item: what it's called when picked up (a keycard, say), and the
  // flag it raises (see story.ts)
  name?: string;
  sets?: string;
  // "appears when triggered": not there until an operable `item` target reveals it (see operables.ts)
  dormant?: boolean;
  // RUNTIME ONLY, never in a map file: set on an item the party dropped from its inventory (the id of the
  // drop - see game/dropItem.ts); the played map carries it appended to its items
  dropped?: number;
  // RUNTIME ONLY: a dropped light source's remaining burn time in game ms (see lightSource.ts)
  fuel?: number;
}

// A lift cabin: the cell behind a lift door. Its button (a decal with the
// "lift" action on the `button` wall) takes it to another map's lift.
export interface LiftSpec {
  cell: Vec2;
  button: Direction;
  // the map id it goes to; it arrives in that map's lift leading back here
  to: string;
}

// A catwalk across a tall cell at `height`, walkable along its axis: an
// upper passage crosses over whatever runs along the cell's floor. Stepping
// off its side (or jumping down) drops to the floor.
export interface BridgeSpec {
  cell: Vec2;
  // deck height (wall heights)
  height: number;
  axis: "NS" | "EW";
}

// A ladder up a step face too high to climb otherwise: it stands in the
// lower cell against its wall toward the higher neighbor, and takes the
// party up onto that ledge or back down.
export interface LadderSpec {
  // the lower cell (the ladder's foot)
  cell: Vec2;
  // the side of it the ladder is on, toward the higher cell
  wall: Direction;
}

export interface DoorSpec extends Linked {
  interaction?: Interaction;
  type?: string;
  cell: Vec2;
  // standard: panel slides up and stays open; lift: panel slides to the
  // right (seen from the front) and closes again after a while
  kind: "standard" | "lift";
  // the side the door's front faces (which side is "outside")
  facing: Direction;
  // stenciled onto the panel; "\n" stacks lines (e.g. "EN\nGI\nNE")
  label?: string;
  // run the label down the panel, turned 90 degrees clockwise
  labelVertical?: boolean;
  // where in its cell the door stands: moved this far (cells) toward its
  // front from the middle; at +-DOOR_EDGE_OFFSET it's flush with the cell's
  // edge, in line with the walls there (see doorCrossed)
  offset?: number;
  // this door's own leaf / frame texture set (see doorTextures.ts); unset: the
  // door type's (or the deck's default) one
  leafTexture?: string;
  frameTexture?: string;
  // the chance (0..1) it's there in a variation (see variation.ts) - if not,
  // its cell is an open doorway; unset: always
  chance?: number;
  // its own sounds (see doorSounds.ts): a kind left unset takes its door type's
  sounds?: DoorSounds;
  // locked: it stays shut until its key is known or it's hacked (see story.ts)
  lock?: Lock;
  mechanismOnly?: boolean;
}

// A wall left to chance (see variation.ts): its cell is a wall with this
// chance, else an open floor - a caved-in passage, a blocked corridor.
export interface ChanceWall extends Linked {
  cell: Vec2;
  chance?: number;
}

// A decal (bullet hole, stencil, stain...) projected onto one surface of a
// walkable cell. Positions are in the surface texture's pixels (256 per
// cell), so decals line up with the wall's own pixel grid.
export interface DecalSpec extends Linked, SurfaceAlpha {
  interaction?: Interaction;
  // name in public/decals/index.json
  decal: string;
  // the walkable cell the surface belongs to
  cell: Vec2;
  // a wall seen from that cell (in that direction), its floor or ceiling
  surface: Direction | "floor" | "ceiling";
  // top-left pixel of the decal on the surface, 0..255 (for floors the top
  // of the texture is north)
  x: number;
  y: number;
  // degrees, clockwise as seen looking at the surface
  rotation?: number;
  // bigger or smaller about its middle (1: as it is)
  scale?: number;
  // touching (clicking, tapping) the decal does this - e.g. "lift"
  action?: string;
  // a painted lever or button that really works (touching it works its targets - see operables.ts)
  operable?: OperableSpec;
  // the chance (0..1) it's there in a variation of the deck (see
  // variation.ts); unset: always
  chance?: number;
}

export interface Crewmate {
  o2?: number;
  maxO2?: number;
  id: string;
  name: string;
  role: string;
  hp: number;
  maxHp: number;
  en: number;
  maxEn: number;
}

