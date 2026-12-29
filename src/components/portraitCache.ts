// The speakers' portraits, fetched and decoded before their lines come: a line is drawn with its picture at once.
// `wanted` is the picture asked for (a mood's), `plain` the one to use when there is no such picture.
interface Loaded { url: string | null; picture?: HTMLImageElement }
const loaded = new Map<string, Loaded>();
const loading = new Map<string, Promise<void>>();

const fetchPicture = async (url: string) => {
  const picture = new Image();
  picture.src = url;
  await picture.decode();
  return picture;
};

/** The url to draw, null when there is no picture at all, undefined while it is not known yet. */
export const portraitNow = (wanted: string): string | null | undefined => loaded.get(wanted)?.url;

export function loadPortrait(wanted: string, plain: string): Promise<void> {
  if (loaded.has(wanted)) return Promise.resolve();
  let work = loading.get(wanted);
  if (!work) {
    // (the picture is kept, so the browser keeps it decoded)
    work = fetchPicture(wanted).then(picture => { loaded.set(wanted, { url: wanted, picture }); }, async () => {
      if (plain !== wanted) await loadPortrait(plain, plain);
      loaded.set(wanted, plain === wanted ? { url: null } : loaded.get(plain)!);
    }).finally(() => loading.delete(wanted));
    loading.set(wanted, work);
  }
  return work;
}
