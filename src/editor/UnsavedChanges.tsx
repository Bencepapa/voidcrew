// The yellow bar of the Asset Manager: how many changes are not published, the list of them (each with Jump to,
// Publish and Discard), and "Publish all".
import { useEffect, useState } from "react";
import { t } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";
import { usePendingChanges, type PendingChange } from "./pendingChanges";
import { PublishSlot } from "./publishSlot";
import { sharedConfigured, sharedToken, useSharedAuth } from "./sharedAuth";
import { errorText, SignInPopover } from "./TexturePanel";

const small = "rounded border border-neutral-500 bg-neutral-800 px-2 py-0.5 text-xs text-neutral-100 hover:border-amber-400 disabled:opacity-50";

export function UnsavedChanges({ onError }: { onError: (message: string) => void }) {
  const changes = usePendingChanges();
  useSharedAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState<PendingChange[]>();
  const [message, setMessage] = useState("");
  // a result message fades after a while (the reasons of a failure stay)
  useEffect(() => { if (!message || busy) return; const timer = setTimeout(() => setMessage(""), 15000); return () => clearTimeout(timer); }, [message, busy]);
  const changed = changes.filter(change => !change.unchanged);
  const same = changes.length - changed.length;
  if (!changes.length && !message) return null;

  async function publish(list: PendingChange[]) {
    setBusy(true);
    let published = 0;
    const failed: string[] = [];
    for (const change of list) {
      setMessage(t("assetManager.publishing", { name: change.name }));
      try {
        if (await change.publish()) published++;
        else failed.push(`${change.name}: ${t("assetManager.pending.cancelled")}`);
      } catch (error) { failed.push(`${change.name}: ${errorText(error)}`); }
    }
    setMessage(t("assetManager.publishedN", { n: published, skipped: failed.length }));
    if (failed.length) onError(failed.join(" · "));
    setBusy(false);
  }
  function start(list: PendingChange[]) {
    if (!sharedConfigured) { onError(t("assetManager.notConfigured")); return; }
    if (!sharedToken()) { setLogin(list); return; }
    void publish(list);
  }
  async function discard(change: PendingChange) {
    if (!change.unchanged && !window.confirm(t("assetManager.pending.confirmDiscard", { name: change.name }))) return;
    try { await change.discard(); }
    catch (error) { onError(errorText(error)); }
  }
  const jump = (change: PendingChange) => window.dispatchEvent(new CustomEvent("voidcrew:open-asset",
    { detail: { sample: change.sample, id: change.id, world: change.world } }));

  return <div role="status" className="relative mb-2 flex shrink-0 flex-col gap-1 rounded border border-yellow-500 bg-yellow-900/40 px-3 py-1 text-sm text-yellow-100">
    <div className="flex flex-wrap items-center gap-2">
      {changes.length > 0 && <button type="button" className="underline decoration-dotted" aria-expanded={open} {...searchAnchor("assetManager.pending")} onClick={() => setOpen(!open)}>
        {open ? "▾" : "▸"} {t("assetManager.pending.count", { n: changed.length })}{same > 0 && <> · {t("assetManager.pending.same", { n: same })}</>}
      </button>}
      {message && <span className="text-yellow-200/80">{message}</span>}
      {changed.length > 0 && <PublishSlot><button type="button" className={small} disabled={busy} {...searchAnchor("assetManager.pending.publishAll")}
        onClick={() => start(changed)}>{t("assetManager.pending.publishAll", { n: changed.length })}</button></PublishSlot>}
    </div>
    {open && <ul className="flex max-h-48 flex-col gap-0.5 overflow-auto">
      {changes.map(change => <li key={change.key} className="flex flex-wrap items-center gap-2 text-xs">
        <span className="w-24 shrink-0 text-yellow-200/70">{t(change.kind)}</span>
        <button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => jump(change)}>
          {change.name}{change.unchanged && <span className="text-neutral-400"> · {t("assetManager.pending.noDifference")}</span>}
        </button>
        <button type="button" className={small} onClick={() => jump(change)}>{t("assetManager.pending.jump")}</button>
        {!change.unchanged && <button type="button" className={small} disabled={busy} onClick={() => start([change])}>{t("assetManager.publish")}</button>}
        <button type="button" className={small} disabled={busy} onClick={() => void discard(change)}>{t("assetManager.discard")}</button>
      </li>)}
    </ul>}
    {login && <SignInPopover className="absolute right-2 top-full mt-1" onDone={() => { const list = login; setLogin(undefined); void publish(list); }}
      onCancel={() => setLogin(undefined)} onError={onError}/>}
  </div>;
}
