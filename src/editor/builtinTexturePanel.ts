import { t } from "../i18n";
import { builtinLedger } from "./builtinTextureState";
import type { TextureDraft } from "./textureDrafts";

export async function confirmBuiltinPublish(draft: TextureDraft): Promise<boolean> {
  const builtin = draft.builtin!;
  const { inspectLocalTextureUsage } = await import("./assetUsage");
  const maps = await inspectLocalTextureUsage(builtin.id);
  const usage = maps.length ? t("assetManager.builtin.maps", { maps: maps.join("\n") }) : t("assetManager.builtin.noMaps");
  const base = builtinLedger[builtin.id];
  const changed = base?.hash !== builtin.baseHash || (builtin.baseChangedAt && base?.changedAt !== builtin.baseChangedAt);
  const warning = changed ? "\n\n" + t("assetManager.builtin.repoChanged") : "";
  const action = t(builtin.restore ? "assetManager.builtin.confirmRestore" : "assetManager.builtin.confirmPublish", { name: draft.name });
  return window.confirm(action + "\n\n" + usage + warning);
}
