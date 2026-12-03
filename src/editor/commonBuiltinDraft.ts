import { t } from "../i18n";
import { commonDraftChanged, type CommonDraftBase } from "../game/commonRevisions";
import type { BuiltinLedgerEntry } from "../game/builtinTextureIndex";

export async function confirmCommonBuiltin(
  name: string, draft: { id: string; updated: number; builtin?: CommonDraftBase }, repo?: BuiltinLedgerEntry,
) {
  const { inspectLocalMediaUsage } = await import("./assetUsage");
  // (the list is only a warning: failing to read the local maps must not block publishing)
  const maps = await inspectLocalMediaUsage(draft.id).catch(() => []);
  const usage = maps.length ? t("assetManager.builtin.mediaMaps", { maps: maps.join("\n") }) : t("assetManager.builtin.mediaNoMaps");
  const action = t(draft.builtin?.restore ? "assetManager.builtin.confirmRestore" : "assetManager.builtin.confirmPublish", { name });
  const changed = commonDraftChanged(draft, repo);
  return window.confirm([action, usage, changed && t("assetManager.builtin.repoChanged")].filter(Boolean).join("\n\n"));
}
