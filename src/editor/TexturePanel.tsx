import { PublishSlot } from "./publishSlot";
import { nameFromUpload } from "./uploadName";
import { bundledTextures } from "../game/sharedBuiltins";
// The Assets window's texture editing: the settings of one shared texture (a local draft of a new one, or of a
// published one), the controls of its channel cards, and the yellow "unsaved changes" bar with Publish and Discard.

import { useEffect, useRef, useState } from "react";
import { t, type Key } from "../i18n";
import type { WorldId } from "../game/worlds";
import { StorageFullError } from "./idb";
import { hasAlpha, splitSurface, validatePng, type TransparencySource } from "./imageTools";
import { SharedLoginForm, sharedConfigured, sharedToken, useSharedAuth } from "./sharedAuth";
import { publishDrafts } from "./sharedTextures";
import { publishBuiltinDraft } from "./sharedBuiltinTextures";
import { builtinBaseline, isCodeTexture } from "./builtinTextureState";
import { builtinDraftView, builtinKinds, createBuiltinDraft } from "./builtinTextureDraft";
import { confirmBuiltinPublish } from "./builtinTexturePanel";
import { useImageDrafts } from "./sharedImages";
import { usePropDrafts } from "./sharedProps";
import { useDialogueDrafts } from "./dialogueDrafts";
import { useShopDrafts } from "./shopDrafts";
import { useDoorDrafts } from "./sharedDoorTypes";
import { BUILTIN_CHANNELS, draftById, draftCounts, draftId, discardDraft, isPropTexture, MAP_KEYS, saveDraft, useDrafts, type MapKey, type MapMode, type SurfaceKind, type TextureDraft } from "./textureDrafts";
import type { TextureTuning } from "../render/textureTuning";
import { TEXTURE_MODES, type ChannelEditor } from "./channelEditor";
import { convertLegacy, editableSharedInfo, ensureDraft, textureStatus, useTextureVersion } from "./textureLibrary";

const small = "rounded border border-neutral-500 bg-neutral-800 px-2 py-1 text-xs hover:border-amber-400 aria-pressed:border-amber-400 aria-pressed:bg-neutral-700 disabled:opacity-50";
const rowKey = (k: MapKey) => ("assetManager.row." + k) as Key;

export function AutoBadge({ className = "" }: { className?: string }) {
  return <span className={"rounded bg-amber-500 px-1 text-[10px] font-bold leading-4 text-black " + className} title={t("assetManager.autoHint")}>AUTO</span>;
}

export const errorText = (error: unknown) => error instanceof StorageFullError ? t("assetManager.storageFull") : error instanceof Error ? error.message : String(error);

// a copy to edit (the Blobs stay the same objects, so what was derived from them is kept)
function cloneDraft(d: TextureDraft): TextureDraft {
  return { ...d, kinds: [...d.kinds], transparency: { ...d.transparency }, tuning: d.tuning ? { ...d.tuning } : undefined, maps: { ...d.maps } };
}

const pendingChanges = new Map<string, Promise<void>>();

// ---- editing one texture (shared by its settings and by the channel cards of the maps panel) ----

export type TextureEditor = ReturnType<typeof useTextureEditor>;

// `beforeChange` runs once a change is about to make or alter a draft (a prop makes its own draft there, so that Publish
// carries the texture's change).
export function useTextureEditor(id: string, onError: (message: string) => void, onSelect: (id: string) => void, beforeChange?: () => void) {
  const drafts = useDrafts();
  useTextureVersion();
  const status = id ? textureStatus(id) : "builtin";
  const draft = drafts.find(d => draftId(d) === id);
  const info = editableSharedInfo(id);
  const builtin = isCodeTexture(id) ? builtinBaseline(id) : undefined;
  const meta = info?.meta;
  const [busy, setBusy] = useState(false);

  // the state to show: the draft, or the published texture
  const displayPaths = draft && builtinDraftView(draft) || builtin?.paths;
  const view = draft && !draft.builtin?.restore
    ? { name: draft.name, kinds: draft.kinds, pixelArt: draft.pixelArt, smooth: !!draft.smooth, transparency: draft.transparency, diffuseAlpha: draft.diffuseAlpha, world: draft.world,
        slot: (k: MapKey) => ({ mode: draft.maps[k]?.mode ?? "none" as const, has: !!draft.maps[k]?.blob }) }
    : displayPaths ? { name: displayPaths.label, kinds: builtinKinds(displayPaths), pixelArt: displayPaths.pixelArt,
        smooth: !!displayPaths.smooth, transparency: { source: "alpha" as const, colorKey: "#ff00ff" },
        diffuseAlpha: undefined, world: undefined, slot: (k: MapKey) => {
          const role = k === "gloss" || k === "metal" ? "surface" : k;
          const has = !!(builtin?.entry && !draft?.builtin?.restore ? builtin.entry.files[role] : displayPaths[role]);
          return { mode: has ? "uploaded" as const : "none" as const, has };
        } }
    : meta && info ? { name: meta.name, kinds: meta.kinds, pixelArt: meta.pixelArt, smooth: !!meta.smooth, transparency: meta.transparency, diffuseAlpha: undefined, world: info.world,
        slot: (k: MapKey) => ({ mode: k === "glow" ? "none" as const : meta.maps[k], has: k !== "glow" && meta.maps[k] === "uploaded" }) }
    : undefined;

  // changes a draft (making one from the published texture first)
  async function change(fn: (d: TextureDraft) => TextureDraft | Promise<TextureDraft>) {
    setBusy(true);
    const work = (pendingChanges.get(id) ?? Promise.resolve()).then(async () => {
      beforeChange?.();
      const base = await ensureDraft(id);
      await saveDraft(await fn(cloneDraft(base)));
    });
    const queued = work.catch(() => {});
    pendingChanges.set(id, queued);
    try {
      await work;
    } catch (error) { onError(errorText(error)); }
    finally {
      if (!pendingChanges.has(id) || pendingChanges.get(id) === queued) { pendingChanges.delete(id); setBusy(false); }
    }
  }

  async function chooseFile(key: MapKey, file: File) {
    try {
      await validatePng(file, file.name);
      const blob = file.slice(0, file.size, "image/png");
      const alpha = key === "diffuse" ? await hasAlpha(blob) : false;
      await change(d => {
        d.maps[key] = { mode: "uploaded", blob };
        if (key === "depth") d.aiDepth = false;
        if (key === "diffuse") {
          if (d.baseRev === 0 && !d.builtin) d.name = nameFromUpload(d.name, file.name, 60, ["New texture", "Új textúra"]);
          d.diffuseAlpha = alpha;
          if (alpha) d.transparency.source = "alpha";
          else if (d.transparency.source === "alpha") d.transparency.source = "none";
        }
        return d;
      });
    } catch (error) { onError(errorText(error)); }
  }

  async function chooseSurface(file: File) {
    try {
      await validatePng(file, file.name);
      const blob = file.slice(0, file.size, "image/png");
      const { gloss, metal } = await splitSurface(blob);
      await change(d => {
        if (d.builtin) {
          d.builtin = { ...d.builtin, surface: { blob, gloss, metal } };
          d.maps.gloss = { mode: "uploaded", blob: gloss };
          d.maps.metal = { mode: "uploaded", blob: metal };
        }
        return d;
      });
    } catch (error) { onError(errorText(error)); }
  }

  function setMode(key: MapKey, mode: MapMode, open?: () => void) {
    if (mode === "uploaded" && !view?.slot(key).has) { open?.(); return; }
    void change(d => { d.maps[key] = { ...d.maps[key], mode }; if (key === "depth") d.aiDepth = false; return d; });
  }
  const remove = (key: MapKey) => change(d => { d.maps[key] = { mode: key === "diffuse" ? "uploaded" : "none" }; if (key === "depth") d.aiDepth = false; return d; });
  // the diffuse to run the AI on (the draft is made from the published texture first when needed)
  const diffuseBlob = async () => (draftById(id) ?? await ensureDraft(id)).maps.diffuse.blob;
  // an AI depth (and optionally the normal made from it) become uploaded maps of the draft
  const applyAiMaps = (depth: Blob, normal?: Blob) => change(d => {
    d.maps.depth = { mode: "uploaded", blob: depth }; d.aiDepth = true;
    if (normal) d.maps.normal = { mode: "uploaded", blob: normal };
    return d;
  });
  // the texture's own look tuning (the sliders): kept in the draft, published with the texture
  const setTuning = (patch: TextureTuning | undefined) => change(d => {
    d.tuning = patch ? { ...d.tuning, ...patch } : undefined;
    return d;
  });
  const restoreRepo = async () => {
    try { await saveDraft(await createBuiltinDraft(id, true)); }
    catch (error) { onError(errorText(error)); }
  };
  // "Normal from depth": the uploaded depth, and the normal made from it as an uploaded map
  const depthBlob = async () => (draftById(id) ?? await ensureDraft(id)).maps.depth.blob;
  const applyNormal = (normal: Blob) => change(d => { d.maps.normal = { mode: "uploaded", blob: normal }; return d; });

  const editor = {
    id, status, draft, info, view, busy, builtin, restoreRepo, change, chooseFile, chooseSurface, setMode, remove, setTuning, diffuseBlob, applyAiMaps, onError, onSelect,
    // (what the shared channel UI reads: see channelEditor.ts)
    aiDepth: !!draft?.aiDepth, channels: builtin ? BUILTIN_CHANNELS : MAP_KEYS, modes: TEXTURE_MODES, depthBlob, applyNormal,
  };
  editor satisfies ChannelEditor;
  return editor;
}

// ---- the texture's settings: above the channel cards ----

export function TextureFields({ editor, embedded = false }: { editor: TextureEditor; embedded?: boolean }) {
  const { id, status, draft, info, view, builtin, change, onError, onSelect } = editor;
  const [nameText, setNameText] = useState(view?.name ?? "");
  const nameTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { setNameText(view?.name ?? ""); }, [id, view?.name]);
  useEffect(() => () => clearTimeout(nameTimer.current), [id]);

  async function convert() {
    try { onSelect(await convertLegacy(id)); } catch (error) { onError(errorText(error)); }
  }
  if (status === "legacy") return <div className="my-1 flex flex-col gap-2 text-xs text-neutral-300"><p>{t("assetManager.legacyHint")}</p>
    <button className={small + " self-start"} onClick={() => void convert()}>{t("assetManager.convertLegacy")}</button></div>;
  if (!view) return null;

  const isNew = status === "new";
  const autoKeys = (["normal", "depth"] as const).filter(k => view.slot(k).mode === "auto");
  const colorOk = /^#[0-9a-f]{6}$/i.test(view.transparency.colorKey);
  const setSource = (source: TransparencySource) => void change(d => { d.transparency.source = source; return d; });
  const builtinStatus = builtin?.entry
    ? t("assetManager.builtin.published", { rev: builtin.entry.rev }) : t("assetManager.builtin.label");

  return <div className="mb-2 flex flex-col gap-2 text-sm">
    <p className={"text-xs " + (draft ? "text-yellow-300" : "text-neutral-300")}>
      {builtin ? builtinStatus : isNew ? t("assetManager.statusNew") : draft ? t("assetManager.statusChanged", { rev: draft.baseRev }) : t("assetManager.statusShared", { rev: info?.rev ?? 0 })}
      {autoKeys.length > 0 && <> · <AutoBadge/> {autoKeys.map(k => t(rowKey(k))).join(", ")}</>}
    </p>
    {builtin?.canRestore && !draft && <button className={small + " self-start"} disabled={editor.busy} onClick={() => void editor.restoreRepo()}>{t("assetManager.builtin.restore")}</button>}
    {draft?.builtin?.restore ? <p className="text-xs text-yellow-300">{t("assetManager.builtin.restoreDraft")}</p> : <>
    {!embedded && <><label className="block">{t("assetManager.nameLabel")}
      <input className="mt-1 block w-full rounded border border-neutral-500 bg-neutral-900 px-2 py-1" value={nameText} maxLength={60}
        onKeyDown={e => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }}
        onChange={e => { const v = e.target.value; setNameText(v); clearTimeout(nameTimer.current); if (draft) nameTimer.current = setTimeout(() => void change(d => { d.name = v; return d; }), 350); }}
        onBlur={() => { clearTimeout(nameTimer.current); if (nameText !== view.name) void change(d => { d.name = nameText; return d; }); }}/>
    </label>
    {!builtin && <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1"><legend className="mb-1 text-xs text-neutral-300">{t("assetManager.useLabel")}</legend>
      {(["wall", "floor", "ceiling"] as SurfaceKind[]).map(kind => {
        const on = view.kinds.includes(kind);
        return <label key={kind}><input type="checkbox" checked={on} disabled={on && view.kinds.length === 1} onChange={e => void change(d => { d.kinds = (["wall", "floor", "ceiling"] as SurfaceKind[]).filter(k => k === kind ? e.target.checked : d.kinds.includes(k)); return d; })}/> {t(("assetManager." + kind) as Key)}</label>;
      })}
    </fieldset>}</>}
    <label><input type="checkbox" checked={view.pixelArt} onChange={e => void change(d => { d.pixelArt = e.target.checked; return d; })}/> {t("assetManager.pixelArt")}</label>
    <label title={t("assetManager.smoothHint")}><input type="checkbox" checked={view.smooth} onChange={e => void change(d => { d.smooth = e.target.checked; return d; })}/> {t("assetManager.smooth")}</label>
    {!embedded && !builtin && <label>{t("assetManager.world")} {isNew
      ? <select className={small} value={view.world} onChange={e => { const world = e.target.value as WorldId; void change(d => { d.world = world; return d; }).then(() => { if (draft) onSelect(world + "_shared_" + draft.uuid); }); }}><option value="fantasy">{t("assetManager.fantasy")}</option><option value="scifi">{t("assetManager.scifi")}</option></select>
      : <strong>{t(view.world === "fantasy" ? "assetManager.fantasy" : "assetManager.scifi")}</strong>}</label>}

    <fieldset className="rounded border border-neutral-800 p-2"><legend className="px-1 text-xs text-neutral-300">{t("assetManager.transparency")}</legend>
      <div className="flex flex-col gap-1">
        <label><input type="radio" name={"tr-" + id} checked={view.transparency.source === "alpha"} onChange={() => setSource("alpha")}/> {t("assetManager.tr.alpha")}</label>
        {view.transparency.source === "alpha" && view.diffuseAlpha === false && <p className="ml-5 text-xs text-yellow-300">{t("assetManager.tr.noAlpha")}</p>}
        {view.diffuseAlpha && <p className="ml-5 text-xs text-neutral-400">{t("assetManager.tr.alphaFound")}</p>}
        <label><input type="radio" name={"tr-" + id} checked={view.transparency.source === "colorKey"} onChange={() => setSource("colorKey")}/> {t("assetManager.tr.colorKey")}</label>
        {view.transparency.source === "colorKey" && <div className="ml-5 flex flex-wrap items-center gap-1">
          <input type="color" aria-label={t("assetManager.tr.colorKey")} value={colorOk ? view.transparency.colorKey : "#ff00ff"} onChange={e => void change(d => { d.transparency.colorKey = e.target.value; return d; })}/>
          <input key={view.transparency.colorKey} className={"w-20 " + small} aria-invalid={!colorOk} onKeyDown={e => e.stopPropagation()} onChange={e => { const v = e.target.value; if (/^#[0-9a-f]{6}$/i.test(v)) void change(d => { d.transparency.colorKey = v; return d; }); }} defaultValue={view.transparency.colorKey}/>
          <button className={small} onClick={() => void change(d => { d.transparency.colorKey = "#ff00ff"; return d; })}>{t("assetManager.tr.magenta")}</button>
          <button className={small} onClick={() => void change(d => { d.transparency.colorKey = "#ffffff"; return d; })}>{t("assetManager.tr.white")}</button>
        </div>}
        <label><input type="radio" name={"tr-" + id} checked={view.transparency.source === "none"} onChange={() => setSource("none")}/> {t("assetManager.tr.none")}</label>
      </div>
    </fieldset></>}
  </div>;
}

// the controls of one channel card live in ChannelControls.tsx (shared by every category)
export { ChannelControls } from "./ChannelControls";

// ---- the yellow bar ----

export function UnsavedBar({ onError }: { onError: (message: string) => void }) {
  const propDrafts = usePropDrafts();
  const drafts = useDrafts().filter(draft => {
    const id = draftId(draft);
    return draft.builtin || !isPropTexture(draft.kinds) ||
      (Object.hasOwn(bundledTextures, id) && !propDrafts.some(prop => prop.definition.texture === id));
  });
  // (images - decals and stills - are published one by one from their own properties panel; the bar only reminds)
  const imageDraftList = useImageDrafts();
  const imageDrafts = imageDraftList.length;
  const doorDrafts = useDoorDrafts();
  const dialogueDrafts = useDialogueDrafts();
  const shopDrafts = useShopDrafts();
  const modelDrafts = [
    ...propDrafts.map(draft => ({ ...draft, sample: "prop" })),
    ...doorDrafts.map(draft => ({ ...draft, sample: "door" })),
  ];
  useSharedAuth();
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState(false);
  const [message, setMessage] = useState("");
  // a result message fades after a while
  useEffect(() => { if (!message || busy) return; const timer = setTimeout(() => setMessage(""), 8000); return () => clearTimeout(timer); }, [message, busy]);
  const { added, changed } = draftCounts(drafts);
  if (!drafts.length && !imageDrafts && !modelDrafts.length && !dialogueDrafts.length && !shopDrafts.length && !message) return null;

  async function publish() {
    setBusy(true); setMessage("");
    try {
      const ask = (d: TextureDraft, theirs: number) => window.confirm(t("assetManager.conflict", { name: d.name || t("assetManager.untitled"), theirs, mine: d.baseRev }));
      const report = await publishDrafts(drafts.filter(d => !d.builtin), ask, setMessage);
      for (const draft of drafts.filter(d => d.builtin)) {
        const id = draftId(draft);
        const accepted = await confirmBuiltinPublish(draft);
        if (accepted) setMessage(t("assetManager.publishing", { name: draft.name }));
        const published = accepted && await publishBuiltinDraft(draft, theirs => ask(draft, theirs));
        (published ? report.published : report.skipped).push(id);
      }
      setMessage(t("assetManager.publishedN", { n: report.published.length, skipped: report.skipped.length }));
    } catch (error) { setMessage(""); onError(errorText(error)); }
    finally { setBusy(false); }
  }
  function start() {
    if (!sharedConfigured) { onError(t("assetManager.notConfigured")); return; }
    if (!sharedToken()) { setLogin(true); return; }
    void publish();
  }
  return <div role="status" className="relative mb-2 flex shrink-0 flex-wrap items-center gap-2 rounded border border-yellow-500 bg-yellow-900/40 px-3 py-1 text-sm text-yellow-100">
    {drafts.length > 0 ? <span>{t("assetManager.unsaved", { n: added, m: changed })}</span> : imageDrafts === 0 ? <span>{message}</span> : null}
    {imageDrafts > 0 && <span>{t("assetManager.image.unpublishedBar", { n: imageDrafts })}</span>}
    {propDrafts.length > 0 && <span>{t("assetManager.propDraft.unpublished", { n: propDrafts.length })}</span>}
    {doorDrafts.length > 0 && <span>{t("assetManager.doorType.unpublished", { n: doorDrafts.length })}</span>}
    {dialogueDrafts.length > 0 && <span>{t("assetManager.dialogueDraft.unpublished", { n: dialogueDrafts.length })}</span>}
    {shopDrafts.length > 0 && <span>{t("assetManager.shopDraft.unpublished", { n: shopDrafts.length })}</span>}
    {imageDrafts > 0 && <span className="flex basis-full flex-wrap items-center gap-1">
      {imageDraftList.map(d => <span key={d.id} className="inline-flex items-center overflow-hidden rounded border border-yellow-500/70 text-xs">
        <button type="button" className="px-2 py-0.5 hover:bg-yellow-800/50" title={t("assetManager.image.goToDraft")}
          onClick={() => window.dispatchEvent(new CustomEvent("voidcrew:open-asset", { detail: { sample: d.type === "decal" ? "prop" : d.type === "sky" ? "sky" : "still", id: d.id } }))}>
          {d.name || t("assetManager.untitled")}{d.png ? "" : " · " + t("assetManager.image.emptyDraft")}
        </button>

      </span>)}
    </span>}
    {modelDrafts.length > 0 && <span className="flex basis-full flex-wrap items-center gap-1">
      {modelDrafts.map(draft => <span key={draft.id} className="inline-flex items-center overflow-hidden rounded border border-yellow-500/70 text-xs">
        <button type="button" className="px-2 py-0.5 hover:bg-yellow-800/50" title={t("assetManager.image.goToDraft")}
          onClick={() => window.dispatchEvent(new CustomEvent("voidcrew:open-asset", { detail: { sample: draft.sample, id: draft.id } }))}>
          {draft.definition.name || t("assetManager.untitled")}
        </button>

      </span>)}
    </span>}
    {drafts.length > 0 && message && <span className="text-yellow-200/80">{message}</span>}
    {drafts.length > 0 && <>
      <PublishSlot><button className={small} disabled={busy} onClick={start}>{t("assetManager.publishTextures", { n: drafts.length })}</button></PublishSlot>
      <button className={small} disabled={busy} onClick={() => {
        if (window.confirm(t("assetManager.confirmDiscard", { n: added, m: changed }))) {
          void Promise.all(drafts.map(draft => discardDraft(draft.uuid)));
        }
      }}>{t("assetManager.discard")}</button>
    </>}
    {login && <SignInPopover className="absolute right-2 top-full mt-1" onDone={() => { setLogin(false); void publish(); }} onCancel={() => setLogin(false)} onError={onError}/>}
  </div>;
}

// The sign-in for the shared store (what Publish, or loading the shared library, needs); onDone runs after it worked.
export function SignInPopover({ onDone, onCancel, onError, className = "" }: { onDone: () => void; onCancel: () => void; onError: (message: string) => void; className?: string }) {
  const auth = useSharedAuth();
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try { await auth.signIn(); } catch (error) { setBusy(false); onError(errorText(error)); return; }
    setBusy(false);
    onDone();
  }
  return <div role="dialog" aria-label={t("assetManager.loginTitle")} aria-busy={busy} className={"z-20 w-72 rounded border border-neutral-500 bg-neutral-950 p-3 text-white shadow-xl " + className} onKeyDown={e => { e.stopPropagation(); if (e.key === "Escape") onCancel(); }}>
    <p className="mb-2 text-xs text-neutral-300">{t("assetManager.loginTitle")}</p>
    <SharedLoginForm auth={auth} onSubmit={() => void submit()}/>
    <button className={small + " mt-2"} onClick={onCancel}>{t("assetManager.cancel")}</button>
  </div>;
}
