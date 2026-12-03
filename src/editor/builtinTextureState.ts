import { builtinStoreBase, currentBuiltinIndex } from "../game/builtinIndexState";
export { currentBuiltinIndex, installBuiltinIndex, subscribeBuiltinIndex as subscribeBuiltinTextures } from "../game/builtinIndexState";
import rawLedger from "../game/builtinLedger.json";
import {
  builtinAssetRevision, builtinTexturePaths, builtinTextureSource,
  type BuiltinLedger,
} from "../game/builtinTextureIndex";
import { bundledBuiltinTextures } from "../game/sharedBuiltins";
import { CODE_TEXTURE_SETS } from "../render/textureSets";
import repoTuning from "../render/textureTuning.json";
import type { TextureTuningTable } from "../render/textureTuning";

export const builtinLedger: BuiltinLedger = rawLedger;
export const isCodeTexture = (id: string) => Object.hasOwn(CODE_TEXTURE_SETS, id);
export const codeTextureTuning = (id: string) => (repoTuning as TextureTuningTable)[id];

export function builtinBaseline(id: string) {
  const index = currentBuiltinIndex();
  const code = CODE_TEXTURE_SETS[id];
  const ledger = builtinLedger[id];
  const source = ledger && builtinTextureSource(id, ledger, bundledBuiltinTextures, index);
  const entry = source?.entry;
  const base = import.meta.env.BASE_URL;
  const paths = entry ? builtinTexturePaths(entry, (role, file) =>
    (source.local?.files[role] === file ? base : builtinStoreBase()) + file, base) : code;
  const revision = index && index.rev >= bundledBuiltinTextures.indexRev
    ? builtinAssetRevision(index, id) : entry?.rev ?? 0;
  const canRestore = !!(entry || index?.textures[id]);
  return { paths, entry, revision, canRestore, tuning: entry ? entry.tuning : codeTextureTuning(id) };
}
