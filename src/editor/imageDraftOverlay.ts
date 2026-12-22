// The picture drafts (decals, pickups, stills, skies) as the scene shows them: what Publish would store, laid over the
// published picture in this browser - as a texture's draft is. New pictures are not on any map yet, so they need none.

import { MAX_DECAL_NORMAL } from "../game/bundledImages";
import { builtinImage } from "../render/builtinImages";
import { setImageOverlay, sharedImage, type SharedImage } from "../render/sharedImages";
import { createDraftUrls } from "./draftUrls";
import { decode } from "./imageTools";
import { draftImageFiles, getImageDrafts, imageDrafts, subscribeImageDrafts, type ImageDraft } from "./sharedImages";

const urls = createDraftUrls();
const seen = new Map<string, ImageDraft>();
const working = new Set<Promise<void>>();

async function overlayOf(draft: ImageDraft): Promise<SharedImage | undefined> {
  const published = sharedImage(draft.id);
  if (!published || draft.unchanged) return;
  if (draft.builtin?.restore) return builtinImage(draft.id, true);
  if (!draft.png) return;
  const [{ width, height }, maps] = await Promise.all([decode(draft.png), draftImageFiles(draft)]);
  if (seen.get(draft.id) !== draft) return;
  const at = urls.set(draft.id, maps);
  const { type, world, id, name, surface, purpose, grip, pickup } = draft;
  return {
    id, world, type, name, width, height, purpose, grip, rev: published.rev, url: at.diffuse!,
    normalUrl: at.normal, depthUrl: at.depth, surfaceUrl: at.surface, emissiveUrl: at.emissive,
    ...(type === "decal" && { surface, normalStrength: Math.min(MAX_DECAL_NORMAL, draft.normalStrength ?? 1) }),
    ...(type === "item" && pickup && { pickup: { ...pickup, depthUrl: at.depth ?? "", normalUrl: at.normal ?? "" } }),
  };
}

function sync() {
  const drafts = getImageDrafts();
  const alive = new Set(drafts.map(draft => draft.id));
  for (const id of [...seen.keys()]) {
    if (alive.has(id)) continue;
    seen.delete(id);
    setImageOverlay(id, undefined);
    urls.release(id);
  }
  for (const draft of drafts) {
    if (seen.get(draft.id) === draft) continue;
    seen.set(draft.id, draft);
    const work = overlayOf(draft)
      // (a picture that can't be made yet leaves the published one)
      .catch(() => undefined)
      .then(image => { if (seen.get(draft.id) === draft) setImageOverlay(draft.id, image); })
      .finally(() => { working.delete(work); });
    working.add(work);
  }
}
subscribeImageDrafts(sync);

/** The saved drafts are laid over the published pictures: a scene built after this shows them. */
export async function imageOverlaysReady(): Promise<void> {
  await imageDrafts();
  await Promise.all(working);
}
