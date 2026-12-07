import { useEffect, useState } from "react";
import { hasUnsavedEdits, mapFile, markSaved } from "./mapStore";
import { t } from "../i18n";
import type { GameMap } from "../game/types";
import { bundledMaps } from "../game/sharedBuiltins";
import { SharedLoginForm, sharedButton as button, useSharedAuth } from "./sharedAuth";
import { loadSharedTextures } from "./sharedTextures";
import { loadSharedImages } from "./sharedImages";
import { loadOnce } from "./loadGate";
import { autoLoadShared } from "./autoSharedPrefs";
import { refreshSharedMapHeads, useSharedMapHeads, type SharedMapHead } from "./sharedMapHeads";
import { newerMapRevision } from "./sharedMapRevisions";
import { loadSharedMap, publishSharedMap, rememberSharedOrigin, sharedOrigin, splitSharedTitle } from "./sharedMaps";
import { openAssetManager } from "./AssetManager";
import { registerMap } from "./textureLibrary";
import { parseMap } from "../game/mapFormat";
import type { MapAssetIssue } from "./mapAssetState";
import { checkMapPublication } from "./mapAssetPublication";

import { ConfirmDialog } from "./Dialog";
import { MapList } from "./MapList";

const SEP = " – ";
// the newer versions already offered since the page loaded: each is asked about once
const offered = new Set<string>();

export function SharedEditor({map, openMap, changed}: {map: GameMap; openMap: (m: GameMap) => void; changed: () => void}) {
  const auth = useSharedAuth();
  // (the Assets window warns before it deletes a texture this map uses)
  useEffect(() => { registerMap(map); return () => registerMap(undefined); }, [map]);
  const [open, setOpen] = useState(false);
  const [heads, setHeads] = useState<SharedMapHead[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<{ mapId: string; copy: boolean; issues: MapAssetIssue[] }>();
  // the newest shared version, offered while the open map has unsaved edits
  const [ask, setAsk] = useState<SharedMapHead | null>(null);
  const [publishConflict, setPublishConflict] = useState<{
    mine: number; theirs: number; resolve: (confirmed: boolean) => void;
  } | null>(null);
  const origin = (id: string) => sharedOrigin(map.world, id);
  const remember = (id: string, head: SharedMapHead) => rememberSharedOrigin(map.world, id, head);
  // a signed-in editor on a map the store has a newer version of (the built-in copy the game starts on, say): offered
  // before it is edited, since saving the older one would leave the newer one's changes out
  const listed = useSharedMapHeads(map.world);
  useEffect(() => {
    if (!auth.token) return;
    const from = sharedOrigin(map.world, map.id);
    const id = from?.id ?? map.id;
    const head = listed.find((h) => h.id === id);
    if (!head || newerMapRevision(from?.revision ?? bundledMaps[map.world]?.[id] ?? 0, head.revision) === undefined) return;
    const key = `${map.world}/${id}/${head.revision}`;
    if (offered.has(key)) return;
    offered.add(key);
    setAsk(head);
  }, [auth.token, listed, map.world, map.id]);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setMessage("");
    try { await fn(); } catch (error) { setMessage(String(error)); } finally { setBusy(false); }
  }
  async function refresh() {
    const [latest] = await Promise.all([
      refreshSharedMapHeads(map.world),
      // (the textures and pictures: only when this page load has not fetched them yet - opening the dialog or saving a map
      // changes neither; the Assets window's Refresh button reloads them. A guest's game loads what a map
      // references when the map opens, so it does not list them here at all.)
      autoLoadShared() ? loadOnce("textures", map.world, () => loadSharedTextures(map.world)) : undefined,
      autoLoadShared() ? loadOnce("images", map.world, () => loadSharedImages(map.world)) : undefined,
    ]);
    const available = latest.filter((head) => head.revision > (bundledMaps[map.world]?.[head.id] ?? 0))
      .sort((a, b) => (b.saved_at ?? "").localeCompare(a.saved_at ?? ""));
    setHeads(available);
    changed();
    return available;
  }
  async function save(copy: boolean, withAssets = false) {
    const body = mapFile(map.id);
    if (!body) throw new Error(t("editorShell.shared.mapFileUnavailable"));
    const issues = await checkMapPublication(parseMap(map.id, body), withAssets);
    setBlocked(issues.length ? { mapId: map.id, copy, issues } : undefined);
    if (issues.length) return;
    const previous = copy ? undefined : origin(map.id);
    // (the title is "Place – Name": the place travels with it in the head list, the body has it too)
    const id = previous?.id ?? (copy ? "copy-" + crypto.randomUUID() : map.id);
    const title = map.hasPlace ? `${map.place}${SEP}${map.name}` : map.name;
    const head = await publishSharedMap(map.world, id, title, body, previous?.revision ?? (copy ? 0 : bundledMaps[map.world]?.[id] ?? 0),
      copy ? undefined : (mine, theirs) => new Promise(resolve => setPublishConflict({ mine, theirs, resolve })));
    remember(map.id, head);
    if (!copy && mapFile(map.id) === body) markSaved(map.id);
    await refresh(); setMessage(t("editorShell.shared.savedVersion", { n: head.revision }));
  }
  async function load(head: SharedMapHead) {
    const result = await loadSharedMap(map.world, head);
    openMap(result); setOpen(false);
  }
  return <><button className={button} type="button" onClick={() => {setBlocked(undefined); setOpen(true); void run(refresh);}}>{t("editorShell.shared.button", { who: auth.token ? auth.signedInName : t("editorShell.shared.guest") })}</button>
    {open && <div role="dialog" aria-modal="true" aria-label={t("editorShell.shared.dialog")} onKeyDown={e => { e.stopPropagation(); if (e.key === "Escape") setOpen(false); }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <section className="w-[min(30rem,94vw)] max-h-[85vh] overflow-auto rounded-lg border-2 border-neutral-500 bg-neutral-950 p-5 text-left text-sm text-white shadow-2xl">
        <header className="mb-4 flex items-center justify-between border-b border-neutral-700 pb-3">
          <strong>{t("editorShell.shared.title", { world: map.world })}</strong>
          <button type="button" aria-label={t("editorShell.shared.close")} className={button} onClick={()=>setOpen(false)}>×</button>
        </header>
        <fieldset disabled={busy} className="flex min-w-0 flex-col items-start gap-2">
        {!auth.token ? <SharedLoginForm auth={auth} onSubmit={() => void run(async () => {
          await auth.signIn();
          const latest = await refresh();
          const current = origin(map.id);
          const head = latest.find(h => h.id === (current?.id ?? map.id)) ?? latest[0];
          if (head && (head.id !== current?.id || head.revision !== current?.revision)) {
            if (!hasUnsavedEdits(map.id)) await load(head);
            else setAsk(head);
          }
        })} /> : <>
          <strong>{map.hasPlace ? `${map.place}${SEP}${map.name}` : map.name}</strong>
          <button className={button} onClick={()=>void run(()=>save(false))}>{t("editorShell.shared.saveShared")}</button>
          <p className="text-xs text-neutral-300">{t("editorShell.shared.publishHint")}</p>
          <button className={button} onClick={()=>void run(()=>save(true))}>{t("editorShell.shared.saveAsNew")}</button>
          <p className="text-xs text-neutral-300">{t("editorShell.shared.copyHint")}</p>
          {blocked?.mapId === map.id && <>
            <ul aria-live="polite" className="list-disc space-y-1 break-all pl-5 text-amber-300">
              {blocked.issues.map(({ id, kind, state }) => <li key={kind + ":" + id}>
                {t(state === "draft" ? "editorShell.shared.draftAsset" : "editorShell.shared.missingAsset", { id })}
              </li>)}
            </ul>
            {blocked.issues.every(issue => issue.state === "draft") &&
              <button type="button" className={button} onClick={() => void run(() => save(blocked.copy, true))}>
                {t("editorShell.shared.publishWithAssets")}
              </button>}
          </>}
        </>}
          <button type="button" className="mt-2 text-left underline hover:text-amber-300" onClick={()=>{setOpen(false);openAssetManager("material","");}}>{t("editorShell.shared.texturesInAssets")}</button>
          <strong className="mt-2">{t("editorShell.shared.latestSaves")}</strong>
          <button className={button} onClick={()=>void run(refresh)}>{t("editorShell.shared.refreshList")}</button>
          <p className="text-xs text-neutral-300">{t("editorShell.shared.refreshHint")}</p>
          {!busy && !heads.length && <p>{t("editorShell.shared.noShared")}</p>}
          <MapList itemClass={button + " w-full"} activeClass="" items={heads.map(h => {
            const { place, name } = splitSharedTitle(h.title);
            return { key: h.id, place: place ?? t("mapDialog.noPlace"), name, onPick: () => void run(() => load(h)), node: <>
              <strong>{t("editorShell.shared.open", { title: name })}</strong> · v{h.revision}
              <span className="block text-xs text-neutral-300">{h.saved_by ?? t("editorShell.shared.authorUnrecorded")}{h.saved_at && " · " + new Date(h.saved_at).toLocaleString()} · {h.id.slice(-8)}</span>
            </> };
          })} />
          {auth.token && <button className={button} onClick={()=>{auth.signOut();void run(refresh);}}>{t("editorShell.shared.signOut")}</button>}
        <output aria-live="polite">{busy ? t("editorShell.shared.working") : message}</output>
      </fieldset></section></div>}
    {ask && <ConfirmDialog title={t("editorShell.shared.title", { world: map.world })} message={t("editorShell.shared.confirmOpenLatest", { n: ask.revision })} yes={t("dialog.yes")} no={t("dialog.no")}
      onYes={() => { const h = ask; setAsk(null); void run(() => load(h)); }}
      onNo={() => { setAsk(null); setMessage(t("editorShell.shared.localEditsKept")); }} />}
    {publishConflict && <ConfirmDialog title={t("editorShell.shared.title", { world: map.world })}
      message={t("editorShell.shared.publishConflict", { mine: publishConflict.mine, theirs: publishConflict.theirs })}
      yes={t("dialog.yes")} no={t("dialog.no")}
      onYes={() => { setPublishConflict(null); publishConflict.resolve(true); }}
      onNo={() => { setPublishConflict(null); publishConflict.resolve(false); }} />}
  </>;
}
