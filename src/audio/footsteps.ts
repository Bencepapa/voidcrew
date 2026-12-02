// Footstep sounds and the surface they belong to. Pure: no React, three.js or DOM (tested in footsteps.test.ts).
//
// A footstep sound is a shared sound of category "footstep"; its use says where it is heard: a floor (the default),
// snow or water. Each world has one default floor sound (its oldest uploaded floor footstep), one common snow sound and
// one common water sound (the first of each use). A floor texture may override the world's floor default with another
// floor footstep sound (see render/textureTuning.ts); snow and water are not overridable.
import type { GameMap, Vec2 } from "../game/types";
import { PUDDLE_PROP } from "../game/puddle";
import type { TextureTuning } from "../render/textureTuning";
import { isFootstepUse, type FootstepUse, type SharedSample } from "./sharedSamples";

export type StepSurface = "floor" | "snow" | "water";
export type FootstepSource = "override" | "snow" | "water" | "default" | "none";

export interface FootstepSelection {
  // the sound to play; unset when there is none (silence)
  id?: string;
  // the use of the chosen sound
  use: FootstepUse;
  source: FootstepSource;
  // the floor texture set id the cell shows (also the key of its tuning)
  textureId: string;
}

export const DEFAULT_FLOOR_TEXTURE = "floor1";

type Sound = Pick<SharedSample, "id" | "world" | "category" | "use" | "order">;

const isFootstep = (sound: Sound) => sound.category === "footstep";
export const useOf = (sound: Pick<SharedSample, "category" | "use">): FootstepUse =>
  sound.category === "footstep" && isFootstepUse(sound.use) ? sound.use : "floor";

// the oldest first: a legacy sound (no order) before one uploaded after the field existed; ties by id, so the choice is
// the same on every page load
const byAge = (a: Sound, b: Sound) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id);

/** The world's footstep sounds of one use (or all of them), oldest first. */
export function footstepSounds<T extends Sound>(sounds: readonly T[], world: string, use?: FootstepUse): T[] {
  return sounds.filter(sound => sound.world === world && isFootstep(sound) && (use === undefined || useOf(sound) === use))
    .sort(byAge);
}

/** The world's first (oldest) footstep sound of `use`; undefined: none. */
export function defaultFootstep<T extends Sound>(sounds: readonly T[], world: string, use: FootstepUse = "floor"): T | undefined {
  return footstepSounds(sounds, world, use)[0];
}

/** A texture's footstep override, only when it names a floor footstep sound of the same world. */
export function footstepOverride<T extends Sound>(
  sounds: readonly T[], world: string, tuning: TextureTuning | undefined,
): T | undefined {
  const id = tuning?.footstepSound;
  if (!id) return undefined;
  return sounds.find(sound => sound.id === id && sound.world === world && isFootstep(sound) && useOf(sound) === "floor");
}

/** The floor texture set a cell shows (the per-cell layer, else the deck's floor, else the renderer's default). */
export function floorTextureAt(map: Pick<GameMap, "floorAt" | "textures">, x: number, y: number): string {
  const own = map.floorAt?.(x, y);
  const deck = map.textures?.floor;
  return own || (typeof deck === "string" ? deck : undefined) || DEFAULT_FLOOR_TEXTURE;
}

const isOutdoor = (map: Pick<GameMap, "ceilingTextureAt" | "textures">, x: number, y: number) =>
  (map.ceilingTextureAt?.(x, y) ?? map.textures?.ceiling) === "sky";

const hasPuddle = (map: Pick<GameMap, "props">, x: number, y: number) =>
  !!map.props?.some(prop => prop.prop === PUDDLE_PROP && prop.cell.x === x && prop.cell.y === y);

/**
 * The surface a cell is walked on: a puddle is water; outdoors under rain, water; outdoors under snow, snow; else the
 * floor. Weather that is only indoors does not reach the open cells.
 */
export function stepSurface(
  map: Pick<GameMap, "weather" | "ceilingTextureAt" | "textures" | "props">, x: number, y: number,
): StepSurface {
  if (hasPuddle(map, x, y)) return "water";
  const weather = map.weather;
  if (!weather || !isOutdoor(map, x, y)) return "floor";
  if (weather.type === "snow" && (weather.snowCover ?? 0.6) > 0) return "snow";
  if (weather.type === "rain" && (weather.wetness ?? 0.6) > 0) return "water";
  return "floor";
}

/**
 * Which footstep sound a cell plays: its texture's override, else the world's floor default; on snow or water the
 * world's common sound for that surface, and its floor sound when it has none. No sound at all: silence (id unset).
 */
export function selectFootstep<T extends Sound>(input: {
  sounds: readonly T[];
  world: string;
  textureId: string;
  tuning?: TextureTuning;
  surface?: StepSurface;
}): FootstepSelection {
  const { sounds, world, textureId, tuning, surface = "floor" } = input;
  const override = footstepOverride(sounds, world, tuning);
  const floor = override ?? defaultFootstep(sounds, world, "floor");
  if (surface === "snow") {
    const snow = defaultFootstep(sounds, world, "snow");
    return snow ? { id: snow.id, use: "snow", source: "snow", textureId }
      : floor ? { id: floor.id, use: "floor", source: override ? "override" : "default", textureId }
        : { use: "floor", source: "none", textureId };
  }
  if (surface === "water") {
    const water = defaultFootstep(sounds, world, "water");
    return water ? { id: water.id, use: "water", source: "water", textureId }
      : floor ? { id: floor.id, use: "floor", source: override ? "override" : "default", textureId }
        : { use: "floor", source: "none", textureId };
  }
  return floor ? { id: floor.id, use: "floor", source: override ? "override" : "default", textureId }
    : { use: "floor", source: "none", textureId };
}

/** The sound of a step into `cell` of the map (null-ish: nothing to play). */
export function footstepForCell<T extends Sound>(input: {
  sounds: readonly T[];
  world: string;
  map: Pick<GameMap, "weather" | "ceilingTextureAt" | "textures" | "props" | "floorAt">;
  cell: Vec2;
  tuningFor: (textureId: string) => TextureTuning | undefined;
}): FootstepSelection {
  const textureId = floorTextureAt(input.map, input.cell.x, input.cell.y);
  return selectFootstep({
    sounds: input.sounds,
    world: input.world,
    textureId,
    tuning: input.tuningFor(textureId),
    surface: stepSurface(input.map, input.cell.x, input.cell.y),
  });
}
