// The game's worlds: each its own maps (src/maps/<world>/), assets and way of
// going round. Void Crew (sci-fi) is the ship loop - base, scan, run aboard
// a derelict, back; Void Fantasy is open: you start in its first map and,
// when the party falls, wake again there. The engine is the same.

import { FANTASY_ARMOR_ART } from "./fantasyArmor";
import { SHEET_INGREDIENT_TYPES } from "./sheetIngredients";
import type { LookSpec } from "./look";
import { PUDDLE_PROP } from "./puddle";

export type WorldId = "scifi" | "fantasy";

export interface WorldDef {
  id: WorldId;
  name: string;
  tagline: string;
  // the map the world starts in (and where the party wakes, if it falls)
  startMap: string;
  // "ship": the base / scan / derelict loop; "open": no base, you respawn
  loop: "ship" | "open";
  // the colour look of the world's maps that have none of their own (see look.ts); none by default.
  // A map's own look, { "preset": "none" } too, replaces it.
  defaultLook?: LookSpec;
}

export const WORLDS: Record<WorldId, WorldDef> = {
  scifi: {
    id: "scifi",
    name: "Void Crew",
    tagline: "Board derelict ships, strip them, get out.",
    startMap: "deck2-engineering",
    loop: "ship",
  },
  fantasy: {
    id: "fantasy",
    name: "Void Fantasy",
    tagline: "Torchlit dungeons, forests and the things in them.",
    startMap: "copy-9c2fb7ce-9855-41ca-9b2d-bedd9cc5b437", // Ingame Temető
    loop: "open",
  },
};

const WORLD_IDS = Object.keys(WORLDS) as WorldId[];
export const isWorldId = (id: string | null | undefined): id is WorldId => !!id && (WORLD_IDS as string[]).includes(id);

// which world each map belongs to (its folder under src/maps/)
const mapWorlds = new Map<string, WorldId>();
export function registerMapWorld(id: string, world: WorldId) {
  mapWorlds.set(id, world);
}
export function worldOfMap(id: string): WorldId {
  return mapWorlds.get(id) ?? "scifi";
}

const STORE_KEY = "voidcrew.world";

// Single-world builds always use the packaged world.
const builtWorld = import.meta.env?.VITE_WORLD as string | undefined;
export const LOCKED_WORLD: WorldId | null = isWorldId(builtWorld) ? builtWorld : null;

export function startWorld(): WorldId {
  if (LOCKED_WORLD) return LOCKED_WORLD;
  const fromUrl = typeof location !== "undefined" ? new URLSearchParams(location.search).get("world") : null;
  if (isWorldId(fromUrl)) return fromUrl;
  try {
    const stored = localStorage.getItem(STORE_KEY);
    if (isWorldId(stored)) return stored;
  } catch {
    // (no storage: the default)
  }
  // (nothing asked for: Void Fantasy)
  return "fantasy";
}

// remembers the world, and reopens the game in it
export function switchWorld(world: WorldId) {
  try {
    localStorage.setItem(STORE_KEY, world);
  } catch {
    // (nothing to remember with)
  }
  const url = new URL(location.href);
  url.searchParams.delete("map");
  url.searchParams.delete("seed");
  url.searchParams.set("world", world);
  location.href = url.toString();
}

// The world the editor and the palettes work in now: set when a map opens.
let current: WorldId = startWorld();
export const activeWorld = (): WorldId => current;
export function setActiveWorld(world: WorldId) {
  current = world;
}

// ---- assets: which world a texture set, prop, actor or decal is for ----

// the fantasy names that don't start with "fantasy"
const FANTASY_ASSETS = new Set([
  "ogre1", "goblin1", "goblin2", "wolf1", "necromancer1", "mage1", "thief1", "smith1", "skeleton1",
  "raven", "butterfly",
  "potion_red", "potion_blue", "scroll", "purse", "sword", "skull", "coins", "dagger", "arrows", "gem",
  "bracket_fungus", ...Object.keys(SHEET_INGREDIENT_TYPES), "ark_fruit", "grimoire", "ark_ration", ...Object.keys(FANTASY_ARMOR_ART), "star_shield", "bone_amulet", "signet_ring",
  "bat_wing", "goblin_ear", "swamp_petal", "peat_fungus", "charcoal", "honeydew", "eyeball", "death_cap",
  "shovel", "ash_staff", "iron_shortsword", "flanged_mace", "travel_hat", "cloth_hood", "gilded_crown",
  "torch", "lantern", "candle", "empty_bottle", "wisp_bottle", "wisp_spark", "wisp",
  "salamander", "salamander_tail",
  "torch1", "pedestal1", "tree1", "tree2", "pine1", "bush1", "bush2", "fern1", "barrel1", "deadtree1",
  "fence1", "arch1",
  "roof_slope", "roof_slope_flat", "roof_flat", "roof_corner", "roof_corner_flat", "roof_inner", "roof_inner_flat",
  "roof_ridge", "roof_hipend", "roof_pyramid",
  "fence_block", "fence_edge", "fence_mid",
  "fantasy_bokor_kerek", "fantasy_bokor_bogyos", "fantasy_bokor_pazsit",
  "grass_small", "grass_medium", "grass_large", "grass_white", "grass_yellow", "grass_blades",
  "fern_big", "bush_leafy", "grass_tall", "leaves_pile", "mushrooms", "wildflowers",
  "puddle_small", "puddle_large", "puddle_long", "cart_ruts", "footpath", "footpath_bend", "cartwheel",
]);
// what both worlds may use
const SHARED_ASSETS = new Set(["sky", "chamfer1", "chamfer2", "pillar1", "pillar2", "lever1", "button1", "plate1", "trapcell1", "arrowslit1", "glyph1", "blocker1", PUDDLE_PROP]);

export function assetWorld(id: string): WorldId {
  // (tesztsztori: remove together - the test story's actors and items are fantasy ones)
  return id.startsWith("fantasy") || id.startsWith("tesztsztori") || FANTASY_ASSETS.has(id) ? "fantasy" : "scifi";
}
// whether an asset is offered in a world's palettes
export function assetInWorld(id: string, world: WorldId = current): boolean {
  return SHARED_ASSETS.has(id) || assetWorld(id) === world;
}
