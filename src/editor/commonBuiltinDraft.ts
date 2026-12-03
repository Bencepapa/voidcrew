import { t } from "../i18n";
import { commonDraftChanged, type CommonDraftBase } from "../game/commonRevisions";
import type { BuiltinLedgerEntry } from "../game/builtinTextureIndex";

export function confirmCommonBuiltin(
  name: string, draft: { updated: number; builtin?: CommonDraftBase }, repo?: BuiltinLedgerEntry,
) {
  const action = t(draft.builtin?.restore ? "assetManager.builtin.confirmRestore" : "assetManager.builtin.confirmPublish", { name });
  const changed = commonDraftChanged(draft, repo);
  return window.confirm([action, changed && t("assetManager.builtin.repoChanged")].filter(Boolean).join("\n\n"));
}
