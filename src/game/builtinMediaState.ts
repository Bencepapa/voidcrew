import rawLedger from "./builtinLedger.json";
import { builtinStoreBase, currentBuiltinIndex } from "./builtinIndexState";
import { builtinKey, type BuiltinAsset } from "./builtinMediaIndex";
import { builtinAssetRevision, builtinSource, type BuiltinIndex, type BuiltinLedger } from "./builtinTextureIndex";
import { bundledBuiltinTextures as snapshot } from "./sharedBuiltins";

const ledger: BuiltinLedger = rawLedger;
type MediaKind = "images" | "sounds" | "actors" | "props";
export interface BuiltinMediaDraft { baseRev: number; baseHash: string; baseChangedAt: string; restore?: boolean }

export function builtinMediaBaseline<K extends MediaKind>(kind: K, id: string, base: string) {
  type Entry = NonNullable<BuiltinIndex[K]>[string];
  const repo = ledger[builtinKey(kind, id)];
  const index = currentBuiltinIndex();
  const remote = index?.[kind]?.[id];
  const baked = snapshot[kind]?.[id];
  const source = repo && builtinSource<BuiltinAsset>(repo, snapshot.indexRev, baked, index && { rev: index.rev, entry: remote });
  const entry = source?.entry as Entry | undefined;
  const revision = index && index.rev >= snapshot.indexRev ? builtinAssetRevision(index, id, kind) : entry?.rev ?? 0;
  return {
    repo, entry, revision, canRestore: !!(entry || remote),
    url: (role: string, file: string) => ((source?.local?.files as Record<string, string> | undefined)?.[role] === file ? base : builtinStoreBase()) + file,
  };
}

export function builtinMediaDraft(kind: MediaKind, id: string, restore = false): BuiltinMediaDraft {
  const { repo, revision } = builtinMediaBaseline(kind, id, "");
  return { baseRev: revision, baseHash: repo.hash, baseChangedAt: repo.changedAt, restore };
}
