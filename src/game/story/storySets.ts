// The story's sets on whatever copy of a map is played. The repo's copy is dressed, but a newer one in the shared store or
// an unsaved draft in the browser takes its place, and would bring back the bare map: the set goes on as it is taken in
// from the store, and again as it is played. One that carries the set already is left as its author has it.
import type { MapFile } from "../mapFormat";
import { textureTuning } from "../../render/textureTuning";
import { cryptDressed, dressCrypt, isDeletedType, mendCrypt, smallSpiders } from "./cryptSet";
import { dressOpening } from "./openingSet";

interface StorySet { has: (file: MapFile) => boolean; dress: (file: MapFile) => MapFile }
type Dress = StorySet["dress"];

export const CRYPT = "copy-33133162-7b23-4509-b7dc-781fa1be6042";
const opens = (texture: string) => !!textureTuning(texture)?.skyBehind;

// The tracks since replaced, by map: a copy that still names the old one gets the new; any other is its author's.
const MUSIC: Record<string, [was: string, now: string]> = {
  "copy-9c2fb7ce-9855-41ca-9b2d-bedd9cc5b437": ["fantasy_sound_4da8f116-7a4b-40cf-a7d1-0b570a1bf9ad", "crypt-echoes"],
  "copy-33133162-7b23-4509-b7dc-781fa1be6042": ["fantasy_sound_b48e6c87-9da2-442c-a043-87eb12758531", "crypt-ambient"],
};
function withMusic(id: string, file: MapFile): MapFile {
  const swap = Object.hasOwn(MUSIC, id) ? MUSIC[id] : undefined;
  return swap && file.music?.sound === swap[0] ? { ...file, music: { ...file.music, sound: swap[1] } } : file;
}

const SETS: Record<string, StorySet> = {
  "copy-9c2fb7ce-9855-41ca-9b2d-bedd9cc5b437": {
    has: file => !!file.props?.some(prop => prop.id?.startsWith("opening-")),
    dress: dressOpening as unknown as Dress,
  },
  [CRYPT]: {
    has: file => cryptDressed(file, opens),
    dress: file => dressCrypt(file as never, opens) as unknown as MapFile,
  },
  "copy-b8bfcc85-b318-49bb-ba31-99a879c2c5fd": {
    has: file => !file.actors?.some(isDeletedType), dress: smallSpiders as unknown as Dress,
  },
};

// (a copy dressed before the digger was moved clear of the lantern)
function withDigger(id: string, file: MapFile): MapFile {
  const old = (prop: NonNullable<MapFile["props"]>[number]) => prop.id === "opening-digger" && prop.offset?.[0] === -0.28 && prop.offset[1] === -0.49;
  return id === "copy-9c2fb7ce-9855-41ca-9b2d-bedd9cc5b437" && file.props?.some(old)
    ? { ...file, props: file.props.map(prop => old(prop) ? { ...prop, offset: [-0.4, -0.49] as [number, number] } : prop) } : file;
}

// (the removed test story's things, still lying on a copy: each is the game's own thing it was drawn as)
const RENAMED: Record<string, string> = { tesztsztori_gyuru: "coins", tesztsztori_fagyerc: "gem", tesztsztori_runakard: "sword" };
function withItems(file: MapFile): MapFile {
  return file.items?.some(it => Object.hasOwn(RENAMED, it.item))
    ? { ...file, items: file.items.map(it => Object.hasOwn(RENAMED, it.item) ? { ...it, item: RENAMED[it.item] } : it) } : file;
}

// (the crypt's skull door is the plate's alone to open)
function withMechanism(id: string, file: MapFile): MapFile {
  const hand = (door: NonNullable<MapFile["doors"]>[number]) => door.x === 5 && door.y === 3 && !door.mechanismOnly;
  return id === "copy-33133162-7b23-4509-b7dc-781fa1be6042" && file.doors?.some(hand)
    ? { ...file, doors: file.doors.map(door => hand(door) ? { ...door, mechanismOnly: true } : door) } : file;
}

export function withStorySet(id: string, source: MapFile): MapFile {
  const file = withMechanism(id, withItems(withDigger(id, withMusic(id, source))));
  const set = Object.hasOwn(SETS, id) ? SETS[id] : undefined;
  if (!set || set.has(file)) return file;
  try {
    return set.dress({ ...file, props: file.props ?? [], actors: file.actors ?? [], sounds: file.sounds ?? [], faceTextures: file.faceTextures ?? [] });
  } catch (error) {
    // (the grave filled in, the stone gone: the map as it is)
    console.warn(`[story] ${id}: the scene's set does not fit the map`, error);
    return file;
  }
}

/** The map as the story has it now. `mended`: the gravedigger has stopped the hole in the crypt. */
export const storyFile = (id: string, file: MapFile, mended: boolean): MapFile => {
  const dressed = withStorySet(id, file);
  return id === CRYPT && mended ? mendCrypt({ ...dressed, sounds: dressed.sounds ?? [], faceTextures: dressed.faceTextures ?? [] } as never) as unknown as MapFile : dressed;
};
