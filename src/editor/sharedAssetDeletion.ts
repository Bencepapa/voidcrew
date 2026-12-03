import { commonRepoBuiltin } from "../game/commonRepo";
import { t } from "../i18n";
import { assetLocation, removeAssetObjects, retiredFile, type AssetTarget } from "./assetDeletionLogic";
import { assetIsRetired, rememberAssetRetirements } from "./assetRetirements";
import { sharedConfigured, sharedProject, sharedRequest, sharedToken, sharedUpload } from "./sharedAuth";
import { listSharedObjects } from "./sharedTextures";

const bucket = "/storage/v1/object/void-textures";
const markerFolder = "deleted";
const cacheKey = `voidcrew:deleted-assets:${sharedProject}`;
const fresh = { cache: "no-store" } as const;

export function applyCachedAssetRetirements() {
  if (!sharedConfigured) return;
  try {
    const files: unknown = JSON.parse(localStorage.getItem(cacheKey) ?? "[]");
    if (Array.isArray(files)) rememberAssetRetirements(files.filter(file => typeof file === "string"));
  } catch { /* Storage is optional. */ }
}

function cacheRetirements(files: readonly string[]) {
  rememberAssetRetirements(files);
  try {
    const previous: unknown = JSON.parse(localStorage.getItem(cacheKey) ?? "[]");
    localStorage.setItem(cacheKey, JSON.stringify([...new Set([...(Array.isArray(previous) ? previous : []), ...files])]));
  } catch { /* Storage is optional. */ }
}

export async function refreshAssetRetirements(signal?: AbortSignal) {
  if (!sharedConfigured) return;
  const files = await listSharedObjects(markerFolder, { ...fresh, signal });
  cacheRetirements(files.map(file => file.name));
}

export async function checkAssetPublication(target: AssetTarget) {
  await refreshAssetRetirements();
  if (assetIsRetired(target)) throw new Error(t("assetManager.delete.retired"));
}

export async function deletePublishedAsset(target: AssetTarget) {
  if ((target.kind === "dialogue" || target.kind === "shop" || target.kind === "story") &&
    commonRepoBuiltin(target.kind, target.id, target.world)) throw new Error(t("assetManager.err.notEditable"));
  const location = assetLocation(target);
  if (!location) throw new Error(t("assetManager.err.notEditable"));
  if (!sharedConfigured || !sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
  const file = retiredFile(target);
  const outcome = await removeAssetObjects(location, {
    list: path => listSharedObjects(path, fresh),
    remove: async prefixes => {
      try {
        return await sharedRequest(bucket, { method: "DELETE", body: JSON.stringify({ prefixes }) });
      } catch (error) {
        throw new Error(t("assetManager.err.needDeleteSql") + " " + (error instanceof Error ? error.message : String(error)));
      }
    },
  });
  if (outcome !== "deleted") {
    throw new Error(t(outcome === "missing" ? "assetManager.err.nothingToDelete"
      : outcome === "partial" ? "assetManager.delete.partial" : "assetManager.err.needDeleteSql"));
  }
  try {
    await sharedUpload(`${bucket}/${markerFolder}/${file}`, "{}", "application/json");
  } catch (error) {
    await refreshAssetRetirements().catch(() => undefined);
    if (!assetIsRetired(target)) throw new Error(t("assetManager.delete.markerFailed", { error: error instanceof Error ? error.message : String(error) }));
  } finally {
    cacheRetirements([file]);
  }
}
