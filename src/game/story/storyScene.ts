// A scene (`@scene` passage) is played step by step: the engine runs the passage (state changes at once) and hands
// the host an ordered list of beats to present. Skipping therefore loses no state. Pure code.
/** Where the scene's camera stands, from the party's cell and facing: cells forward and to the right, `h` above the
 * standing eye; degrees up (`pitch`) and clockwise (`yaw`); `fov` across the shorter screen side (none: the game's) */
export interface CameraPose { forward: number; side: number; h: number; pitch: number; yaw: number; fov?: number }
/** How far a prop is moved from where the map puts it (same axes); `tilt` rolls it about the party's facing */
export interface ObjectMove { forward: number; side: number; h: number; tilt: number; turn: number }
export const CAMERA_KEYS = ["forward", "side", "h", "pitch", "yaw", "fov"] as const;
export const MOVE_KEYS = ["forward", "side", "h", "tilt", "turn"] as const;

/** A scene's light, over the map's own: glow and rays as the map settings have them; the rays come from `source`
 * (a prop on the map) instead of the sun. None given: the map's. */
export interface SceneGlow { strength?: number; rays?: number; threshold?: number; source?: string }
export const GLOW_KEYS = ["strength", "rays", "threshold"] as const;

export type SceneBeat =
  /** no glow: back to the map's */
  | { k: "glow"; glow?: SceneGlow; ms: number }
  /** blurred, doubled sight: 0 clear .. 1 */
  | { k: "blur"; amount: number; ms: number }
  /** no pose: back to the game's camera */
  | { k: "camera"; pose?: CameraPose; ms: number }
  /** `target`: a prop's id on the map, else the first prop of that type */
  | { k: "object"; target: string; move: ObjectMove; ms: number }
  /** `auto`: of a timed passage, it does not wait for the player; the waits pace it */
  | { k: "line"; speaker?: string; text: string; auto?: true }
  /** the looping background sound from here on (no id: none) */
  | { k: "ambient"; id?: string }
  /** the screen blacked out or shown again, fading over `ms` */
  | { k: "black"; on: boolean; ms: number }
  | { k: "sfx"; id: string }
  | { k: "wait"; ms: number };

export type SceneMove = Extract<SceneBeat, { k: "camera" | "object" | "glow" | "blur" }>;
const isMove = (beat: SceneBeat): beat is SceneMove => beat.k === "camera" || beat.k === "object" || beat.k === "glow" || beat.k === "blur";

export interface SceneCursor {
  /** the beat the player stopped at (a line or a wait); beats.length at the end */
  index: number;
  black: boolean;
  fadeMs: number;
  /** sounds passed on the way here, to be started now */
  sounds: string[];
  /** camera and prop moves passed on the way here */
  moves: SceneMove[];
  /** the loop that should be sounding */
  ambient?: string;
}

/** Play from `from` up to the next beat that takes time: a line (waits for the player) or a wait. */
export function runScene(beats: readonly SceneBeat[], from: number, black: boolean, ambient?: string): SceneCursor {
  const cursor: SceneCursor = { index: from, black, fadeMs: 0, sounds: [], moves: [], ...(ambient && { ambient }) };
  for (; cursor.index < beats.length; cursor.index++) {
    const beat = beats[cursor.index];
    if ((beat.k === "line" && !beat.auto) || beat.k === "wait") break;
    if (beat.k === "line") continue;
    if (beat.k === "ambient") { if (beat.id) cursor.ambient = beat.id; else delete cursor.ambient; }
    else if (isMove(beat)) cursor.moves.push(beat);
    else if (beat.k === "sfx") cursor.sounds.push(beat.id);
    else { cursor.black = beat.on; cursor.fadeMs = beat.ms; }
  }
  return cursor;
}

/** Skip to the end: only the screen's final state remains, no sounds, no waiting. */
export function skipScene(beats: readonly SceneBeat[], from: number, black: boolean): SceneCursor {
  const moves: SceneCursor["moves"] = [];
  for (const beat of beats.slice(from)) {
    if (beat.k === "black") black = beat.on;
    else if (isMove(beat)) moves.push({ ...beat, ms: 0 });
  }
  return { index: beats.length, black, fadeMs: 0, sounds: [], moves };
}
