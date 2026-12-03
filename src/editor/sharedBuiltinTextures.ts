import { BUILTIN_INDEX_FOLDER, builtinIndexPath, emptyBuiltinIndex, latestBuiltinRevision, parseBuiltinIndex } from "../game/builtinTextureIndex";
import { publishBuiltinTexture } from "../game/publishBuiltinTexture";
import { t } from "../i18n";
import { currentBuiltinIndex, installBuiltinIndex } from "./builtinTextureState";
import { validatePng } from "./imageTools";
import { loadOnce } from "./loadGate";
import { SharedHttpError, sharedConfigured, sharedProject, sharedRequest, sharedUpload } from "./sharedAuth";
import { sharedAssetBase } from "./sharedTextures";
import { discardDraft, draftById, saveDraft, type TextureDraft } from "./textureDrafts";
import { draftTextureBlobs } from "./textureLibrary";

async function readLatest() {
  const signal = AbortSignal.timeout(15_000);
  const list = await sharedRequest<{ name: string }[]>("/storage/v1/object/list/void-textures", {
    method: "POST", body: JSON.stringify({ prefix: BUILTIN_INDEX_FOLDER, limit: 1, sortBy: { column: "created_at", order: "desc" } }), signal,
  });
  const rev = latestBuiltinRevision(list);
  if (!rev) return emptyBuiltinIndex();
  const response = await fetch(sharedAssetBase() + builtinIndexPath(rev), { signal });
  if (!response.ok) throw new Error(`Could not read built-in texture index r${rev} (HTTP ${response.status}).`);
  return parseBuiltinIndex(await response.json(), rev);
}

export function loadBuiltinTextures(): Promise<void> {
  if (!sharedConfigured) return Promise.resolve();
  return loadOnce("builtinTextures", sharedProject, async () => {
    try { installBuiltinIndex(await readLatest(), sharedAssetBase()); }
    catch (error) { console.warn("[shared] Built-in texture index:", error); }
  });
}

async function insert(path: string, body: Blob | string, contentType: string) {
  try {
    await sharedUpload("/storage/v1/object/void-textures/" + path, body, contentType);
    return "inserted" as const;
  } catch (error) {
    if (error instanceof SharedHttpError) {
      if (error.status === 409 || (error.status === 400 && /already exists|duplicate/i.test(error.message))) return "exists" as const;
      if (error.status === 415) throw new Error(t("assetManager.err.needSql"));
    }
    throw error;
  }
}

export async function publishBuiltinDraft(draft: TextureDraft, ask: (theirs: number) => boolean): Promise<boolean> {
  const builtin = draft.builtin!;
  await loadBuiltinTextures();
  const files = builtin.restore ? [] : await Promise.all(Object.entries(await draftTextureBlobs(draft)).map(async ([role, blob]) => {
    await validatePng(blob, role);
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())), b => b.toString(16).padStart(2, "0")).join("");
    return { role: role as keyof Awaited<ReturnType<typeof draftTextureBlobs>>, hash, blob };
  }));
  const fields = builtin.restore ? undefined : {
    ...builtin.fields, label: draft.name.trim() || t("assetManager.untitled"),
    pixelArt: draft.pixelArt, smooth: draft.smooth, tuning: draft.tuning, files,
  };
  const refresh = async () => {
    const latest = await readLatest();
    installBuiltinIndex(latest, sharedAssetBase());
    return latest;
  };
  const next = await (async () => {
    try {
      const initial = currentBuiltinIndex() ?? await refresh();
      return await publishBuiltinTexture({ readLatest: refresh, insert }, initial, builtin.id, draft.baseRev, fields, ask, () => new Date().toISOString());
    } catch (error) {
      console.warn("[shared] Built-in texture publication:", error);
      throw new Error(t("assetManager.builtin.publishError"));
    }
  })();
  if (!next) return false;
  installBuiltinIndex(next, sharedAssetBase());
  const current = draftById(builtin.id);
  if (current === draft) await discardDraft(draft.uuid);
  else if (current) await saveDraft({ ...current, baseRev: next.rev });
  return true;
}
