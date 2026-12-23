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

import type { Direction } from "../types";
import type { WindowAction, WindowFace } from "../windowGlass";

/** `@place x y facing`: where the party stands from now on */
export interface ScenePlace { x: number; y: number; facing: Direction }

export type SceneBeat =
  | ({ k: "glass"; action: WindowAction; ms: number } & WindowFace)
  /** no glow: back to the map's */
  | { k: "glow"; glow?: SceneGlow; ms: number }
  /** blurred, doubled sight: 0 clear .. 1 */
  | { k: "blur"; amount: number; ms: number }
  | { k: "sun"; amount: number; ms: number }
  /** no pose: back to the game's camera */
  | { k: "camera"; pose?: CameraPose; ms: number }
  /** `target`: a prop's id on the map, else the first prop of that type */
  | { k: "object"; target: string; move: ObjectMove; ms: number }
  /** `auto`: of a timed passage, it does not wait for the player; the waits pace it */
  | { k: "line"; speaker?: string; mood?: string; text: string; auto?: true }
  /** the looping background sound from here on (no id: none) */
  | { k: "ambient"; id?: string }
  /** the screen blacked out or shown again, fading over `ms` */
  | { k: "black"; on: boolean; ms: number }
  /** a still picture over the world, fading in over `ms`; no `src`: gone again */
  | { k: "image"; src?: string; ms: number }
  /** a prop kept out of sight (`on`) or shown again; unlike moves it outlasts the scene */
  | { k: "hide"; target: string; on: boolean; ms: number }
  /** the log says who joined or left the party, where the beat falls */
  | { k: "notice"; action: "join" | "leave"; who: string }
  /** the party steps `cells` cells forward, where the beat falls */
  | { k: "walk"; cells: number }
  | { k: "place"; at: ScenePlace }
  /** the NPC with this uid walks up to the party, or (`away`) off and back to its own place */
  | { k: "approach"; target: string; away?: true }
  /** the line on screen goes away (until the next line) */
  | { k: "clear" }
  | { k: "sfx"; id: string }
  | { k: "wait"; ms: number };

export type SceneMove = Extract<SceneBeat, { k: "camera" | "object" | "glow" | "blur" | "sun" | "hide" | "glass" }>;

export function resolveSceneImage(id: string, lookup: (id: string) => { url: string } | undefined, baseUrl: string): string {
  return lookup(id)?.url ?? `${baseUrl}story/${id}.webp`;
}
export const isSceneMove = (beat: SceneBeat): beat is SceneMove => beat.k === "glass" || beat.k === "camera" || beat.k === "object" || beat.k === "glow" || beat.k === "blur" || beat.k === "sun" || beat.k === "hide";

export interface SceneCursor {
  /** the beat the player stopped at (a line or a wait); beats.length at the end */
  index: number;
  black: boolean;
  fadeMs: number;
  /** the still picture that should be showing, and how long it takes to come */
  image?: string;
  imageMs: number;
  /** sounds passed on the way here, to be started now */
  sounds: string[];
  /** camera and prop moves passed on the way here */
  moves: SceneMove[];
  /** cells the party should step forward, passed on the way here */
  walk?: number;
  /** the cell the party is put on, before it steps */
  place?: ScenePlace;
  /** NPCs to walk up to the party */
  approach?: { target: string; away?: true }[];
  /** party changes to announce */
  notices?: { action: "join" | "leave"; who: string }[];
  /** the loop that should be sounding */
  ambient?: string;
}

export function sceneLineAtCursor(beats: readonly SceneBeat[], index: number) {
  const current = beats[index];
  if (current?.k === "line") return current;
  for (let i = Math.min(index, beats.length) - 1; i >= 0; i--) {
    const beat = beats[i];
    if (beat.k === "clear") return;
    if (beat.k === "line" && (beat.auto || !current)) return beat;
  }
}

export type ScenePreviewCursor = SceneCursor & {
  line?: Extract<SceneBeat, { k: "line" }>;
  preview: true;
};

function applySceneBeat(cursor: SceneCursor, beat: SceneBeat) {
  switch (beat.k) {
    case "ambient": if (beat.id) cursor.ambient = beat.id; else delete cursor.ambient; break;
    case "image":
      if (beat.src) cursor.image = beat.src; else delete cursor.image;
      cursor.imageMs = beat.ms;
      break;
    case "notice": (cursor.notices ??= []).push({ action: beat.action, who: beat.who }); break;
    case "walk": cursor.walk = (cursor.walk ?? 0) + beat.cells; break;
    case "place": cursor.place = beat.at; delete cursor.walk; break;
    case "approach": (cursor.approach ??= []).push(beat); break;
    case "sfx": cursor.sounds.push(beat.id); break;
    case "black": cursor.black = beat.on; cursor.fadeMs = beat.ms; break;
    default: if (isSceneMove(beat)) cursor.moves.push(beat);
  }
}

export function sceneBeatTimes(beats: readonly SceneBeat[]): number[] {
  let atMs = 0;
  return beats.map(beat => {
    const start = atMs;
    if (beat.k === "wait") atMs += beat.ms;
    return start;
  });
}

/** Sample from the beginning of the scene. When supplied, `from` is the inclusive sound playback boundary in ms. */
export function sceneStateAt(beats: readonly SceneBeat[], ms: number, from = Infinity): ScenePreviewCursor {
  const cursor: SceneCursor = { index: 0, black: false, fadeMs: 0, imageMs: 0, sounds: [], moves: [] };
  const time = Math.max(0, ms);
  let atMs = 0;
  for (; cursor.index < beats.length && atMs <= time; cursor.index++) {
    const beat = beats[cursor.index];
    if (beat.k === "wait") {
      atMs += beat.ms;
      if (atMs > time) break;
    } else if (beat.k !== "sfx" || (atMs >= from && time !== Infinity)) applySceneBeat(cursor, beat);
  }
  if (time === Infinity) {
    cursor.fadeMs = cursor.imageMs = 0;
    cursor.moves = cursor.moves.map(move => ({ ...move, ms: 0 }));
  }
  const line = sceneLineAtCursor(beats, cursor.index);
  return { ...cursor, preview: true, ...(line && { line }) };
}

/** Play from `from` up to the next beat that takes time: a line (waits for the player) or a wait. */
export function runScene(beats: readonly SceneBeat[], from: number, black: boolean, ambient?: string, image?: string): SceneCursor {
  const cursor: SceneCursor = { index: from, black, fadeMs: 0, imageMs: 0, sounds: [], moves: [], ...(ambient && { ambient }), ...(image && { image }) };
  for (; cursor.index < beats.length; cursor.index++) {
    const beat = beats[cursor.index];
    if ((beat.k === "line" && !beat.auto) || beat.k === "wait") break;
    applySceneBeat(cursor, beat);
  }
  return cursor;
}

/** Skip to the end: only the screen's final state remains, no sounds, no waiting. */
export function skipScene(beats: readonly SceneBeat[], from: number, black: boolean, image?: string, ambient?: string): SceneCursor {
  const moves: SceneCursor["moves"] = [];
  let walk = 0;
  let place: ScenePlace | undefined;
  const approach: NonNullable<SceneCursor["approach"]> = [];
  const notices: NonNullable<SceneCursor["notices"]> = [];
  for (const beat of beats.slice(from)) {
    if (beat.k === "black") black = beat.on;
    else if (beat.k === "image") image = beat.src;
    else if (beat.k === "notice") notices.push({ action: beat.action, who: beat.who });
    else if (beat.k === "walk") walk += beat.cells;
    else if (beat.k === "place") { place = beat.at; walk = 0; }
    else if (beat.k === "ambient") ambient = beat.id;
    else if (beat.k === "approach") approach.push(beat);
    else if (isSceneMove(beat)) moves.push({ ...beat, ms: 0 });
  }
  return { index: beats.length, black, fadeMs: 0, imageMs: 0, sounds: [], moves, ...(image && { image }), ...(ambient && { ambient }), ...(walk && { walk }), ...(place && { place }), ...(approach.length && { approach }), ...(notices.length && { notices }) };
}
