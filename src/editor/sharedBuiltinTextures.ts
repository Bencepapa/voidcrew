import { publishBuiltinTexture } from "../game/publishBuiltinTexture";
import { t } from "../i18n";
import { validatePng } from "./imageTools";
import { builtinUpload, publishToBuiltinIndex } from "./sharedBuiltinIndex";
import { discardDraft, draftById, saveDraft, type TextureDraft } from "./textureDrafts";
import { draftTextureBlobs } from "./textureLibrary";

export async function publishBuiltinDraft(draft: TextureDraft, ask: (theirs: number) => boolean): Promise<boolean> {
  const builtin = draft.builtin!;
  const files = builtin.restore ? [] : await Promise.all(Object.entries(await draftTextureBlobs(draft)).map(async ([role, blob]) => {
    await validatePng(blob, role);
    const upload = await builtinUpload(role, blob, "png", "image/png");
    return { ...upload, role: role as keyof Awaited<ReturnType<typeof draftTextureBlobs>> };
  }));
  const fields = builtin.restore ? undefined : {
    ...builtin.fields, label: draft.name.trim() || t("assetManager.untitled"),
    pixelArt: draft.pixelArt, smooth: draft.smooth, tuning: draft.tuning, perches: draft.perches, files,
  };
  const next = await publishToBuiltinIndex((store, initial) =>
    publishBuiltinTexture(store, initial, builtin.id, draft.baseRev, fields, ask, () => new Date().toISOString()));
  if (!next) return false;
  const current = draftById(builtin.id);
  if (current === draft) await discardDraft(draft.uuid);
  else if (current) await saveDraft({ ...current, baseRev: next.rev });
  return true;
}
