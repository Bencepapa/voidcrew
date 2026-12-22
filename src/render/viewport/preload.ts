import { TEXTURE_SETS, type TextureSetFiles } from "../textureSets";

const LOAD_WAIT_MS = 10_000;

export const textureSetUrls = (id: string): (string | undefined)[] => {
  const set = (TEXTURE_SETS as Record<string, TextureSetFiles | undefined>)[id];
  return set ? [set.diffuse, set.normal, set.depth, set.surface, set.emissive, set.glow] : [];
};

/** The pictures loaded before they are put on anything, so nothing turns blank meanwhile; not waited for beyond a limit. */
export async function preloadPictures(urls: Iterable<string | undefined>, load: (url: string) => Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all([...new Set(urls)].filter(url => url !== undefined).map(load)),
    new Promise(resolve => { timer = setTimeout(resolve, LOAD_WAIT_MS); }),
  ]);
  clearTimeout(timer);
}
