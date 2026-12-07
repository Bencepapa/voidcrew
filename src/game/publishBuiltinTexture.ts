import { assetFileHash, assetFilePath, type BuiltinAsset, type BuiltinKind } from "./builtinMediaIndex";
import {
  builtinAssetRevision, builtinIndexPath, mergeBuiltinIndex,
  type BuiltinFields, type BuiltinIndex, type BuiltinMap,
} from "./builtinTextureIndex";
import type { TextureTuning } from "../render/textureTuning";
import { readPerches, type PerchSpec } from "./perches";

interface PublishFile { role: BuiltinMap; hash: string; blob: Blob }
interface PublishDescription extends BuiltinFields { tuning?: TextureTuning; perches?: PerchSpec[]; files: PublishFile[] }
interface Store {
  readLatest(): Promise<BuiltinIndex>;
  insert(path: string, value: Blob | string, contentType: string): Promise<"inserted" | "exists">;
}

export interface BuiltinUpload { role: string; hash: string; blob: Blob; ext: string; mime: string }
export interface BuiltinPublication { fields: object; files: BuiltinUpload[] }

export function publishBuiltinTexture(
  store: Store, index: BuiltinIndex, id: string, baseRev: number, draft: PublishDescription | undefined,
  ask: (theirs: number) => boolean, timestamp: () => string,
) {
  const { files, perches, ...fields } = draft ?? { files: [] };
  return publishBuiltinAsset(store, index, "textures", id, baseRev, draft && {
    fields: { ...fields, ...(perches === undefined ? {} : { perches: readPerches(perches, "texture") }) },
    files: files.map(file => ({ ...file, ext: "png", mime: "image/png" })),
  }, ask, timestamp);
}

export async function publishBuiltinAsset(
  store: Store, index: BuiltinIndex, kind: BuiltinKind, id: string, baseRev: number, draft: BuiltinPublication | undefined,
  ask: (theirs: number) => boolean, timestamp: () => string,
): Promise<BuiltinIndex | undefined> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const theirs = builtinAssetRevision(index, id, kind);
    if (theirs !== baseRev && !ask(theirs)) return;
    baseRev = theirs;
    const rev = index.rev + 1;
    let entry: BuiltinAsset | undefined;
    if (draft) {
      const previous = index[kind]?.[id]?.files as Record<string, string> | undefined;
      const paths: Record<string, string> = {};
      for (const { role, hash, blob, ext, mime } of draft.files) {
        const old = previous?.[role];
        if (old && old.endsWith("." + ext) && assetFileHash(old) === hash) {
          paths[role] = old;
        } else {
          const path = assetFilePath(kind, id, rev, role, hash, ext);
          // Concurrent attempts at this path carry identical bytes.
          await store.insert(path, blob, mime);
          paths[role] = path;
        }
      }
      if (kind !== "props" && !paths[kind === "sounds" ? "sound" : "diffuse"]) throw new Error("Missing built-in asset file.");
      entry = { ...draft.fields, rev, publishedAt: timestamp(), files: paths };
    }
    const next = mergeBuiltinIndex(index, id, entry, kind);
    if (await store.insert(builtinIndexPath(rev), JSON.stringify(next), "application/json") === "inserted") return next;
    const latest = await store.readLatest();
    if (latest.rev < rev) throw new Error("The new built-in index is unavailable.");
    index = latest;
  }
  throw new Error("The built-in index is busy.");
}
