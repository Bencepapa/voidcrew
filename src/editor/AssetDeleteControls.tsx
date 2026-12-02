import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { assetLocation, type AssetTarget } from "./assetDeletionLogic";
import { inspectAssetUsage } from "./assetUsage";
import { Dialog, DIALOG_BUTTON, DIALOG_PRIMARY } from "./Dialog";
import { deletePublishedAsset } from "./sharedAssetDeletion";
import { sharedConfigured, useSharedAuth } from "./sharedAuth";
import { neutralStyle } from "./inspector/parts";

type Usage = Awaited<ReturnType<typeof inspectAssetUsage>>;
type Mode = "draft" | "shared";

export function AssetDeleteControls({ target, name, removeDraft, published, disabled, onError, onNotice }: {
  target: AssetTarget;
  name: string;
  removeDraft?: () => void | Promise<void>;
  published?: boolean;
  disabled?: boolean;
  onError: (message: string) => void;
  onNotice?: (message: string) => void;
}) {
  const auth = useSharedAuth();
  const [mode, setMode] = useState<Mode>();
  const [usage, setUsage] = useState<Usage>();
  const [busy, setBusy] = useState(false);
  const deleting = useRef(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function close() {
    if (deleting.current) return;
    request.current?.abort();
    setMode(undefined);
  }
  function open(next: Mode) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setUsage(undefined);
    setMode(next);
    void inspectAssetUsage(target, controller.signal).then(result => {
      if (!controller.signal.aborted) setUsage(result);
    }).catch(() => {
      if (!controller.signal.aborted) setUsage({ hits: [], incomplete: true });
    });
  }
  async function remove() {
    if (!mode || deleting.current) return;
    deleting.current = true;
    setBusy(true);
    onError("");
    try {
      if (mode === "shared") await deletePublishedAsset(target);
      await removeDraft?.();
      onNotice?.(t("assetManager.deleted", { name }));
      setMode(undefined);
    } catch (error) {
      onError(error instanceof Error ? error.message : String(error));
      setMode(undefined);
    } finally {
      deleting.current = false;
      setBusy(false);
    }
  }

  const shared = published && sharedConfigured && !!auth.token && !!assetLocation(target);
  if (!removeDraft && !shared && !mode) return null;
  const label = (value: Mode) => t(value === "shared" ? "assetManager.delete.shared" : "assetManager.delete.draft");
  return <div className="flex flex-wrap gap-1" style={neutralStyle}>
    {removeDraft && <button type="button" className={DIALOG_BUTTON} disabled={disabled || busy} onClick={() => open("draft")}>{label("draft")}</button>}
    {shared && <button type="button" className={DIALOG_BUTTON} disabled={disabled || busy} onClick={() => open("shared")}>{label("shared")}</button>}
    {mode && <Dialog title={label(mode)} onClose={close}>
      <p className="mb-3">{t(mode === "shared" ? "assetManager.delete.sharedWarning" : "assetManager.delete.draftWarning", { name })}</p>
      {mode === "shared" && removeDraft && <p className="mb-3">{t("assetManager.delete.alsoDraft")}</p>}
      <p className="font-semibold">{t("assetManager.delete.usage")}</p>
      {!usage ? <p role="status">{t("assetManager.delete.searching")}</p> : <>
        {usage.hits.length ? <ul className="my-2 list-disc pl-5">
          {usage.hits.map(hit => <li key={JSON.stringify(hit)}>{t(`assetManager.delete.${hit.group}`)} · {hit.label}</li>)}
        </ul> : <p>{t("assetManager.delete.none")}</p>}
        {usage.incomplete && <p className="mt-2 text-amber-300">{t("assetManager.delete.incomplete")}</p>}
      </>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={DIALOG_BUTTON} autoFocus disabled={busy} onClick={close}>{t("assetManager.cancel")}</button>
        <button type="button" className={DIALOG_PRIMARY} disabled={busy || !usage || (mode === "shared" && !shared)} onClick={() => void remove()}>{label(mode)}</button>
      </div>
    </Dialog>}
  </div>;
}
