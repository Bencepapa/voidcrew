import rawLedger from "../game/builtinLedger.json";
import {
  builtinAssetRevision, builtinTexturePaths, builtinTextureSource,
  type BuiltinIndex, type BuiltinLedger,
} from "../game/builtinTextureIndex";
import { bundledBuiltinTextures } from "../game/sharedBuiltins";
import { CODE_TEXTURE_SETS } from "../render/textureSets";
import repoTuning from "../render/textureTuning.json";
import type { TextureTuningTable } from "../render/textureTuning";

export const builtinLedger: BuiltinLedger = rawLedger;
export const isCodeTexture = (id: string) => Object.hasOwn(CODE_TEXTURE_SETS, id);
export const codeTextureTuning = (id: string) => (repoTuning as TextureTuningTable)[id];

let index: BuiltinIndex | undefined;
let storeBase = "";
const listeners = new Set<() => void>();
export function subscribeBuiltinTextures(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const currentBuiltinIndex = () => index;
export function installBuiltinIndex(next: BuiltinIndex, base: string) {
  if (index && next.rev <= index.rev) return;
  index = next;
  storeBase = base;
  for (const listener of listeners) listener();
}

export function builtinBaseline(id: string) {
  const code = CODE_TEXTURE_SETS[id];
  const ledger = builtinLedger[id];
  const source = ledger && builtinTextureSource(id, ledger, bundledBuiltinTextures, index);
  const entry = source?.entry;
  const base = import.meta.env.BASE_URL;
  const paths = entry ? builtinTexturePaths(entry, (role, file) =>
    (source.local?.files[role] === file ? base : storeBase) + file, base) : code;
  const revision = index && index.rev >= bundledBuiltinTextures.indexRev
    ? builtinAssetRevision(index, id) : entry?.rev ?? 0;
  const canRestore = !!(entry || index?.textures[id]);
  return { paths, entry, revision, canRestore, tuning: entry ? entry.tuning : codeTextureTuning(id) };
}
