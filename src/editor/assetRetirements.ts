import { retiredFile, type AssetKind, type AssetTarget } from "./assetDeletionLogic";

const retired = new Set<string>();
const kinds = new Map<string, AssetKind[]>();
const listeners = new Set<() => void>();
let version = 0;

export const assetIsRetired = (target: AssetTarget) => retired.has(retiredFile(target));
/** What an id has been deleted as: a common name can be both a dialogue and a shop. */
export const retiredKinds = (id: string): readonly AssetKind[] => kinds.get(id) ?? [];
export const assetRetirementVersion = () => version;
export const subscribeAssetRetirements = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function rememberAssetRetirements(files: readonly string[]) {
  const before = retired.size;
  for (const file of files) {
    if (retired.has(file)) continue;
    retired.add(file);
    const mark = /^[a-z]+--([a-z]+)--(.+)\.json$/.exec(file);
    if (mark) kinds.set(mark[2], [...(kinds.get(mark[2]) ?? []), mark[1] as AssetKind]);
  }
  if (retired.size === before) return;
  version++;
  for (const listener of listeners) listener();
}
