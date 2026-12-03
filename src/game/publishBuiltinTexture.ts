import {
  builtinAssetRevision, builtinFileHash, builtinFilePath, builtinIndexPath, mergeBuiltinIndex,
  type BuiltinFields, type BuiltinFiles, type BuiltinIndex, type BuiltinMap, type BuiltinTexture,
} from "./builtinTextureIndex";
import type { TextureTuning } from "../render/textureTuning";

interface PublishFile { role: BuiltinMap; hash: string; blob: Blob }
interface PublishDescription extends BuiltinFields { tuning?: TextureTuning; files: PublishFile[] }
interface Store {
  readLatest(): Promise<BuiltinIndex>;
  insert(path: string, value: Blob | string, contentType: string): Promise<"inserted" | "exists">;
}

export async function publishBuiltinTexture(
  store: Store, index: BuiltinIndex, id: string, baseRev: number, draft: PublishDescription | undefined,
  ask: (theirs: number) => boolean, timestamp: () => string,
): Promise<BuiltinIndex | undefined> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const theirs = builtinAssetRevision(index, id);
    if (theirs !== baseRev && !ask(theirs)) return;
    baseRev = theirs;
    const rev = index.rev + 1;
    let entry: BuiltinTexture | undefined;
    if (draft) {
      const { files, ...fields } = draft;
      const previous = index.textures[id]?.files;
      const paths: Partial<BuiltinFiles> = {};
      for (const { role, hash, blob } of files) {
        const old = previous?.[role];
        if (old && builtinFileHash(old) === hash) {
          paths[role] = old;
        } else {
          const path = builtinFilePath(id, rev, role, hash);
          // A concurrent attempt can only have inserted the very same bytes at this path.
          await store.insert(path, blob, "image/png");
          paths[role] = path;
        }
      }
      if (!paths.diffuse) throw new Error("Missing built-in diffuse map.");
      entry = { ...fields, rev, publishedAt: timestamp(), files: { ...paths, diffuse: paths.diffuse } };
    }
    const next = mergeBuiltinIndex(index, id, entry);
    if (await store.insert(builtinIndexPath(rev), JSON.stringify(next), "application/json") === "inserted") return next;
    const latest = await store.readLatest();
    if (latest.rev < rev) throw new Error("The new built-in texture index is unavailable.");
    index = latest;
  }
  throw new Error("The built-in texture index is busy.");
}
