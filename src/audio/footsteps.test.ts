// Run: npx tsx src/audio/footsteps.test.ts
import assert from "node:assert/strict";
import {
  defaultFootstep, floorTextureAt, footstepForCell, footstepOverride, footstepSounds, selectFootstep, stepSurface,
} from "./footsteps";
import { readSoundDefinition, type SharedSample } from "./sharedSamples";
import type { GameMap } from "../game/types";
import type { TextureTuning } from "../render/textureTuning";

const sound = (id: string, world: "fantasy" | "scifi", use?: "floor" | "snow" | "water", order?: number, category: "footstep" | "effect" = "footstep") =>
  ({ id, world, use, order, category, name: id, format: "wav", bytes: 1, duration: 1, volume: 0.6, rate: 1, url: "" }) as SharedSample;

const legacy1 = sound("fantasy_sound_00000000-0000-4000-8000-000000000001", "fantasy");
const legacy2 = sound("fantasy_sound_00000000-0000-4000-8000-000000000002", "fantasy");
const older = sound("fantasy_sound_00000000-0000-4000-8000-000000000003", "fantasy", "floor", 10);
const newer = sound("fantasy_sound_00000000-0000-4000-8000-000000000004", "fantasy", "floor", 20);
const otherWorld = sound("scifi_sound_00000000-0000-4000-8000-000000000005", "scifi", "floor", 1);
const snow = sound("fantasy_sound_00000000-0000-4000-8000-000000000006", "fantasy", "snow", 30);
const water = sound("fantasy_sound_00000000-0000-4000-8000-000000000007", "fantasy", "water", 40);
const notFootstep = sound("fantasy_sound_00000000-0000-4000-8000-000000000008", "fantasy", "floor", 1, "effect");
const all = [newer, older, legacy2, legacy1, otherWorld, snow, water, notFootstep];

// the first uploaded (oldest) floor footstep is the default: a legacy (unfielded) one first, ties by id
assert.equal(defaultFootstep(all, "fantasy", "floor")?.id, legacy1.id);
assert.equal(defaultFootstep(all, "fantasy", "snow")?.id, snow.id);
assert.equal(defaultFootstep(all, "fantasy", "water")?.id, water.id);
assert.equal(defaultFootstep(all, "scifi", "floor")?.id, otherWorld.id);
assert.equal(defaultFootstep(all, "fantasy", "snow")?.id, snow.id, "the category filters out effects");
assert.deepEqual(footstepSounds(all, "fantasy", "floor").map(s => s.id), [legacy1.id, legacy2.id, older.id, newer.id]);
assert.equal(footstepSounds(all, "fantasy").length, 6, "five fantasy footstep sounds and the effect is left out");

// an override is only a floor footstep sound of the same world
const override = (id?: string): TextureTuning => ({ footstepSound: id });
assert.equal(footstepOverride(all, "fantasy", override(older.id))?.id, older.id);
assert.equal(footstepOverride(all, "fantasy", override(snow.id)), undefined, "snow is not a floor choice");
assert.equal(footstepOverride(all, "fantasy", override(otherWorld.id)), undefined, "another world's sound is not used");
assert.equal(footstepOverride(all, "fantasy", override(notFootstep.id)), undefined);
assert.equal(footstepOverride(all, "fantasy", override("fantasy_sound_missing")), undefined);

// the texture's override wins on a floor; a missing one falls back to the world default
assert.deepEqual(selectFootstep({ sounds: all, world: "fantasy", textureId: "fantasyfloor1", tuning: override(older.id) }),
  { id: older.id, use: "floor", source: "override", textureId: "fantasyfloor1" });
assert.deepEqual(selectFootstep({ sounds: all, world: "fantasy", textureId: "fantasyfloor1", tuning: override("missing") }),
  { id: legacy1.id, use: "floor", source: "default", textureId: "fantasyfloor1" });
assert.deepEqual(selectFootstep({ sounds: [], world: "fantasy", textureId: "fantasyfloor1" }),
  { use: "floor", source: "none", textureId: "fantasyfloor1" });

// snow and water use their own common sound; without one they fall back to the texture's floor sound
assert.deepEqual(selectFootstep({ sounds: all, world: "fantasy", textureId: "fantasyfloor1", tuning: override(older.id), surface: "snow" }),
  { id: snow.id, use: "snow", source: "snow", textureId: "fantasyfloor1" });
assert.deepEqual(selectFootstep({ sounds: all, world: "fantasy", textureId: "fantasyfloor1", tuning: override(older.id), surface: "water" }),
  { id: water.id, use: "water", source: "water", textureId: "fantasyfloor1" });
const noSnowWater = all.filter(s => s.id !== snow.id && s.id !== water.id);
assert.deepEqual(selectFootstep({ sounds: noSnowWater, world: "fantasy", textureId: "fantasyfloor1", tuning: override(older.id), surface: "snow" }),
  { id: older.id, use: "floor", source: "override", textureId: "fantasyfloor1" });
assert.deepEqual(selectFootstep({ sounds: noSnowWater, world: "fantasy", textureId: "fantasyfloor1", surface: "water" }),
  { id: legacy1.id, use: "floor", source: "default", textureId: "fantasyfloor1" });

// the floor texture of a cell: the layer, else the deck's, else the renderer's default
const textures = { floor: "fantasyfloor1" } as unknown as GameMap["textures"];
assert.equal(floorTextureAt({ floorAt: () => "stone", textures }, 1, 1), "stone");
assert.equal(floorTextureAt({ floorAt: () => "", textures }, 1, 1), "fantasyfloor1");
assert.equal(floorTextureAt({ textures: undefined }, 1, 1), "floor1");

// the surface: a puddle is water even indoors; rain / snow reach the open cells only
const mapOf = (weather: GameMap["weather"], sky = true, props: GameMap["props"] = []) => ({
  weather, props,
  textures: { ceiling: sky ? "sky" : "ceiling1" } as unknown as GameMap["textures"],
}) as GameMap;
assert.equal(stepSurface(mapOf(undefined, true, [{ prop: "puddle_prop", cell: { x: 2, y: 3 }, at: "center" }]), 2, 3), "water");
assert.equal(stepSurface(mapOf({ type: "rain", wetness: 0.4 }), 2, 3), "water");
assert.equal(stepSurface(mapOf({ type: "snow", snowCover: 0.8 }), 2, 3), "snow");
assert.equal(stepSurface(mapOf({ type: "snow", snowCover: 0 }), 2, 3), "floor");
assert.equal(stepSurface(mapOf({ type: "rain" }, false), 2, 3), "floor", "indoors stays dry");
assert.equal(stepSurface(mapOf(undefined), 2, 3), "floor");

// the whole cell choice: the entered cell's texture override and surface
const map = { ...mapOf({ type: "snow", snowCover: 1 }), floorAt: () => "fantasyfloor1", textures: { floor: "fantasyfloor1", ceiling: "sky" } } as unknown as GameMap;
assert.deepEqual(footstepForCell({ sounds: all, world: "fantasy", map, cell: { x: 2, y: 3 }, tuningFor: () => override(older.id) }),
  { id: snow.id, use: "snow", source: "snow", textureId: "fantasyfloor1" });

// the stored definition: footstep sounds get a use (floor by default), others ignore it; the age is kept
const meta = { name: "Steps", category: "footstep", format: "wav", duration: 1, bytes: 10, volume: 0.6, rate: 1 };
assert.equal(readSoundDefinition(meta)?.use, "floor");
assert.equal(readSoundDefinition({ ...meta, use: "snow" })?.use, "snow");
assert.equal(readSoundDefinition({ ...meta, use: "lava" })?.use, "floor");
assert.equal(readSoundDefinition({ ...meta, category: "effect", use: "snow" })?.use, undefined);
assert.equal(readSoundDefinition({ ...meta, order: 123 })?.order, 123);
assert.equal(readSoundDefinition({ ...meta, order: -1 })?.order, undefined);

console.log("footsteps: ok");
