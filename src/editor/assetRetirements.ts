import { retiredFile, type AssetTarget } from "./assetDeletionLogic";

const retired = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

export const assetIsRetired = (target: AssetTarget) => retired.has(retiredFile(target));
export const assetRetirementVersion = () => version;
export const subscribeAssetRetirements = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function rememberAssetRetirements(files: readonly string[]) {
  const before = retired.size;
  for (const file of files) retired.add(file);
  if (retired.size === before) return;
  version++;
  for (const listener of listeners) listener();
}
