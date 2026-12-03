import { BUILTIN_INDEX_FOLDER, builtinIndexPath, emptyBuiltinIndex, latestBuiltinRevision, parseBuiltinIndex, type BuiltinIndex } from "../game/builtinTextureIndex";
import { currentBuiltinIndex, installBuiltinIndex } from "../game/builtinIndexState";
import { t } from "../i18n";
import { loadOnce } from "./loadGate";
import { SharedHttpError, sharedConfigured, sharedProject, sharedRequest, sharedUpload } from "./sharedAuth";
import { sharedAssetBase } from "./sharedTextures";

async function readLatest() {
  const signal = AbortSignal.timeout(15_000);
  const list = await sharedRequest<{ name: string }[]>("/storage/v1/object/list/void-textures", {
    method: "POST", body: JSON.stringify({ prefix: BUILTIN_INDEX_FOLDER, limit: 1, sortBy: { column: "created_at", order: "desc" } }), signal,
  });
  const rev = latestBuiltinRevision(list);
  if (!rev) return emptyBuiltinIndex();
  const response = await fetch(sharedAssetBase() + builtinIndexPath(rev), { signal });
  if (!response.ok) throw new Error(`Could not read built-in asset index r${rev} (HTTP ${response.status}).`);
  return parseBuiltinIndex(await response.json(), rev);
}

export function loadBuiltinAssets(): Promise<void> {
  if (!sharedConfigured) return Promise.resolve();
  return loadOnce("builtinAssets", sharedProject, async () => {
    try { installBuiltinIndex(await readLatest(), sharedAssetBase()); }
    catch (error) { console.warn("[shared] Built-in asset index:", error); }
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

export async function publishToBuiltinIndex(run: (store: { readLatest: typeof readLatest; insert: typeof insert }, initial: BuiltinIndex) => Promise<BuiltinIndex | undefined>) {
  await loadBuiltinAssets();
  const refresh = async () => {
    const latest = await readLatest();
    installBuiltinIndex(latest, sharedAssetBase());
    return latest;
  };
  try {
    const next = await run({ readLatest: refresh, insert }, currentBuiltinIndex() ?? await refresh());
    if (next) installBuiltinIndex(next, sharedAssetBase());
    return next;
  } catch (error) {
    console.warn("[shared] Built-in asset publication:", error);
    throw new Error(t("assetManager.builtin.publishError"));
  }
}

export async function builtinUpload(role: string, blob: Blob, ext: string, mime: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
  const hash = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  return { role, hash, blob, ext, mime };
}
