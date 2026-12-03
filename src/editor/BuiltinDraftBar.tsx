import { PublishSlot } from "./publishSlot";
import { t } from "../i18n";

export function builtinStatus(rev?: number) {
  return rev ? t("assetManager.builtin.published", { rev }) : t("assetManager.builtin.label");
}

export function BuiltinDraftBar({ restore, disabled, busy, onPublish, onDiscard }: {
  restore?: boolean; disabled?: boolean; busy?: boolean; onPublish(): void; onDiscard(): void;
}) {
  const button = "rounded border border-yellow-700 px-2 py-1 disabled:opacity-50";
  return <div className="flex flex-wrap items-center gap-2 rounded border border-yellow-700 bg-yellow-950/40 p-2 text-xs text-yellow-200">
    <span>{t(restore ? "assetManager.builtin.restoreDraft" : "assetManager.image.statusDraft")}</span>
    <PublishSlot><button className={button} type="button" disabled={busy || disabled} onClick={onPublish}>{t("assetManager.publish")}</button></PublishSlot>
    <button className={button} type="button" disabled={busy} onClick={onDiscard}>{t("assetManager.discard")}</button>
  </div>;
}
