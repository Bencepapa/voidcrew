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

export function withStorySet(id: string, file: MapFile): MapFile {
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
