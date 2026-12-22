import { PublishSlot } from "./publishSlot";
import { toned } from "./groupTones";
import { builtinMediaBaseline } from "../game/builtinMediaState";
import { builtinImage, isBuiltinImage } from "../render/builtinImages";
import { BuiltinDraftBar, builtinStatus } from "./BuiltinDraftBar";
import { readSkyFile, SKY_FILE_ACCEPT } from "./skyUpload";
import { skyNameFromFile } from "./skyUploadLogic";
import { AssetDeleteControls } from "./AssetDeleteControls";
import { useEffect, useMemo, useState } from "react";
import { t } from "../i18n";
import { activeWorld } from "../game/worlds";
import { DEFAULT_PICKUP, ITEM_CATEGORIES, type PickupAppearance } from "../game/items";
import { AttachmentGripPicker } from "./AttachmentGripPicker";
import { MAX_DECAL_NORMAL } from "../game/bundledImages";
import { MAX_PICKUP_VALUE, categoryValue, pickupValue } from "../game/pickupValue";
import { sharedImage } from "../render/sharedImages";
import type { DecalSurfaceKind, ImagePurpose, SharedImage, SharedImageType } from "../render/sharedImages";
import { applyTransparency, decode, type Transparency } from "./imageTools";
import { sharedConfigured, useSharedAuth } from "./sharedAuth";
import {
  checkImagePng, createImageDraft, discardImageDraft, getImageDrafts, imageDiffuseUpload, publishImage, resolveImageMaps, reviseSharedImage, saveImageDraft, useImageDrafts,
  type ImageDraft,
} from "./sharedImages";
import { canReviseImage, publishedUuid } from "./imageDraftLogic";
import { errorText, SignInPopover } from "./TexturePanel";
import { active, BUTTON, idle, KindChoice, neutralStyle } from "./inspector/parts";
import { NumberField } from "./NumberField";
import { SkyDraftFields, SkyWrapPreview } from "./SkyDraftFields";
import { ChannelCards, useBlobUrl } from "./ChannelControls";
import { TEXTURE_MODES, type ChannelEditor } from "./channelEditor";
import { fitMapTo } from "./imageChannelFiles";
import { MapEye, type MapMask } from "./MapEye";
import { searchAnchor } from "../search/searchAnchor";
import type { MapKey } from "./textureDrafts";
import type { MaterialMaps } from "./materialMaps";

const field = "block w-full min-w-0 rounded-sm border border-neutral-600 bg-neutral-900 px-2 py-1 text-sm text-neutral-100";

const purposeLabel = (purpose: ImagePurpose | undefined) =>
  purpose === "loading" ? t("assetManager.image.purposeLoading")
    : purpose === "room" ? t("assetManager.image.purposeRoom")
    : t("assetManager.image.purposePortrait");

const surfaceLabel = (surface: DecalSurfaceKind) => t(`editorBar.${surface}`);

export function useImageDraftMaps(draft: ImageDraft | undefined, onError: (message: string) => void): MaterialMaps | undefined {
  const png = draft?.png;
  const source = draft?.transparency.source ?? "alpha";
  const colorKey = draft?.transparency.colorKey ?? "#ff00ff";
  const depth = draft?.channelMaps?.depth;
  const normal = draft?.channelMaps?.normal;
  const normalOff = draft?.channelMaps?.normalOff;
  const depthOff = draft?.channelMaps?.depthOff;
  const emissive = useBlobUrl(draft?.channelMaps?.emissive);
  const surface = useBlobUrl(draft?.channelMaps?.surface);
  const [maps, setMaps] = useState<MaterialMaps>();
  useEffect(() => {
    setMaps(undefined);
    if (!png) return;
    let active = true;
    const urls: string[] = [];
    const url = (blob: Blob) => {
      const next = URL.createObjectURL(blob);
      urls.push(next);
      return next;
    };
    void resolveImageMaps(png, { source, colorKey }, depth, normal).then(result => {
      if (!active) return;
      setMaps({
        diffuse: url(result.diffuse),
        depth: result.depth && !depthOff ? url(result.depth) : undefined,
        normal: result.normal && !normalOff ? url(result.normal) : undefined,
      });
    }).catch(error => { if (active) onError(errorText(error)); });
    return () => {
      active = false;
      urls.forEach(value => URL.revokeObjectURL(value));
    };
  }, [png, source, colorKey, depth, normal, normalOff, depthOff, onError]);
  return useMemo(() => maps && { ...maps, emissive: emissive || undefined, surface: surface || undefined }, [maps, emissive, surface]);
}

// The preview as the game will see it: the colour key / opaque treatment is
// applied to the draft's PNG and the result is an object URL, revoked on change.
export function useImageDraftPreview(draft: ImageDraft | undefined): string {
  const [url, setUrl] = useState("");
  const png = draft?.png;
  const source = draft?.transparency.source;
  const colorKey = draft?.transparency.colorKey;
  useEffect(() => {
    let live = true;
    let created = "";
    setUrl("");
    if (!png) return () => {};
    const transparency: Transparency = { source: source ?? "alpha", colorKey: colorKey ?? "#ff00ff" };
    void applyTransparency(png, transparency).then(processed => {
      if (!live) return;
      created = URL.createObjectURL(processed ?? png);
      setUrl(created);
    }).catch(() => { if (live) setUrl(""); });
    return () => {
      live = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [png, source, colorKey]);
  return url;
}

type MapChannel = "normal" | "depth" | "surface" | "emissive";
const isOffable = (key: MapKey): key is "normal" | "depth" => key === "normal" || key === "depth";
const isOwnMap = (key: MapKey): key is "normal" | "depth" | "emissive" => key === "normal" || key === "depth" || key === "emissive";

async function putMap(base: ImageDraft, channel: MapChannel, file: File) {
  if (!base.png) return;
  // (a map may be larger or smaller than the picture, as a texture's: it is stored in the picture's size)
  const [, diffuse] = await Promise.all([checkImagePng(file, file.name, "portrait"), decode(base.png)]);
  const map = await fitMapTo(file.slice(0, file.size, "image/png"), diffuse);
  if (!map) throw new Error(t("assetManager.pickup.mapSize", { width: diffuse.width, height: diffuse.height }));
  return { ...base.channelMaps, [channel]: map,
    ...(channel === "depth" ? { aiDepth: false, depthOff: false } : channel === "normal" ? { normalOff: false } : {}) };
}

// The picture's maps for the shared channel UI, the same choices as a texture's (Uploaded / Auto / None, Remove, AI depth,
// normal from depth). `get` gives the draft to change: for a published picture it makes one first.
function imageChannelEditor({ type, view, aiDepth, busy, get, save, diffuse, run, chooseDiffuse, onError }: {
  type: SharedImageType;
  view: NonNullable<ChannelEditor["view"]>;
  aiDepth: boolean;
  busy: boolean;
  get: () => Promise<ImageDraft | undefined>;
  save: (patch: Partial<ImageDraft>) => Promise<void>;
  diffuse: () => Promise<Blob | null | undefined>;
  run: (action: () => Promise<void>) => Promise<void>;
  chooseDiffuse: (file: File) => Promise<void>;
  onError: (message: string) => void;
}): ChannelEditor {
  const patch = async (maps: ImageDraft["channelMaps"]) => {
    const base = await get();
    if (base) await save({ channelMaps: { ...base.channelMaps, ...maps } });
  };
  const clear = (key: MapKey, off: boolean) => !isOwnMap(key) ? Promise.resolve()
    : patch({ [key]: undefined, ...(isOffable(key) && { [`${key}Off`]: off }), ...(key === "depth" && { aiDepth: false }) });
  return {
    view, busy, aiDepth,
    channels: type === "decal" ? ["diffuse", "depth", "normal", "emissive"] : ["diffuse", "depth", "normal"],
    accept: key => key === "diffuse" && type === "sky" ? SKY_FILE_ACCEPT : undefined,
    fileLabel: key => key === "diffuse" && type === "sky" ? t("sky.file") : undefined,
    modes: TEXTURE_MODES,
    chooseFile: (key, file) => !isOwnMap(key) ? chooseDiffuse(file) : run(async () => {
      const base = await get();
      const channelMaps = base && await putMap(base, key, file);
      if (channelMaps) await save({ channelMaps });
    }),
    setMode: (key, mode, open) => {
      if (mode === "uploaded") { if (view.slot(key).mode !== "uploaded") open?.(); }
      // (picking the mode already in use is no change: it must not open a draft)
      else if (view.slot(key).mode !== mode) void run(() => clear(key, mode === "none"));
    },
    remove: key => run(async () => {
      if (key !== "diffuse") return clear(key, true);
      if (await get()) await save({ png: null });
    }),
    diffuseBlob: diffuse,
    applyAiMaps: (depth, normal) => patch({ depth, depthOff: false, aiDepth: true, ...(normal && { normal, normalOff: false }) }),
    depthBlob: async () => (await get())?.channelMaps?.depth,
    applyNormal: normal => patch({ normal, normalOff: false }),
    onError,
  };
}

async function fetchBlob(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(t("assetManager.err.fetch", { url }));
  return response.blob();
}

function PublishedDetails({ image, mask, onError, onRevised, onNotice }: { image: SharedImage; mask?: MapMask; onError: (message: string) => void; onNotice?: (message: string) => void; onRevised?: (id: string) => void }) {
  const [reviving, setReviving] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);
  const builtin = isBuiltinImage(image.id) ? builtinMediaBaseline("images", image.id, "") : undefined;
  async function revise(restore = false) {
    setReviving(true);
    try { onRevised?.((await reviseSharedImage(image, restore)).id); }
    catch (error) { onError(errorText(error)); }
    finally { setReviving(false); }
  }
  // an editable picture shows the map controls at once: the first change makes its draft
  const editable = !!builtin || canReviseImage(image);
  const urls: MaterialMaps = {
    diffuse: image.url,
    normal: image.normalNone ? undefined : image.pickup?.normalUrl ?? image.normalUrl,
    depth: image.depthNone ? undefined : image.pickup?.depthUrl ?? image.depthUrl,
    emissive: image.emissiveUrl,
  };
  const slot = (key: MapKey) => {
    if (key === "diffuse") return { mode: "uploaded" as const, has: true };
    if (key === "emissive") return { mode: urls.emissive ? "uploaded" as const : "none" as const, has: !!urls.emissive };
    if (key === "normal" ? image.normalNone : image.depthNone) return { mode: "none" as const, has: false };
    const own = !!urls[key as "normal" | "depth"] && !(key === "normal" ? image.normalAuto : image.depthAuto);
    return { mode: own ? "uploaded" as const : "auto" as const, has: own };
  };
  const revised = async () => {
    const draft = await reviseSharedImage(image);
    onRevised?.(draft.id);
    return draft;
  };
  const mapEditor = imageChannelEditor({
    type: image.type, view: { pixelArt: true, transparency: { source: "alpha", colorKey: "#ff00ff" }, slot },
    aiDepth: !!image.aiDepth, busy: reviving, get: revised, onError,
    save: patch => saveImageDraft({ ...getImageDrafts().find(row => row.id === image.id)!, ...patch, unchanged: false }),
    diffuse: () => fetchBlob(image.url),
    chooseDiffuse: async file => {
      try {
        const draft = await revised();
        await saveImageDraft({ ...draft, ...await imageDiffuseUpload(draft, file), name: draft.name, unchanged: false });
      } catch (error) { onError(errorText(error)); }
    },
    run: async action => {
      setReviving(true);
      try { await action(); }
      catch (error) { onError(errorText(error)); }
      finally { setReviving(false); }
    },
  });
  return <div className="flex min-w-0 flex-col gap-2 text-sm" style={neutralStyle}>
    <p className="text-xs text-neutral-400">{builtin ? builtinStatus(builtin.entry?.rev) : t("assetManager.image.readOnly")}</p>
    {(builtin || canReviseImage(image)) && <button type="button" className={`${BUTTON} ${idle} self-start`} disabled={reviving} title={t("assetManager.image.editHint")} onClick={() => void revise()}>{t("assetManager.image.edit")}</button>}
    {builtin?.canRestore && <button type="button" className={`${BUTTON} ${idle} self-start`} disabled={reviving} onClick={() => void revise(true)}>{t("assetManager.builtin.restore")}</button>}
    <img className="max-h-52 max-w-full self-start object-contain" src={image.url} alt={image.name}/>
    {image.type === "sky" && <SkyWrapPreview url={image.url}/>}
    <p><span className="text-neutral-400">{t("assetManager.image.name")}: </span>{image.name}</p>
    <p><span className="text-neutral-400">{t("assetManager.image.type")}: </span>{t(`assetManager.image.${image.type}`)}</p>
    {image.type === "portrait"
      ? <p><span className="text-neutral-400">{t("assetManager.image.purpose")}: </span>{purposeLabel(image.purpose)}</p>
      : image.surface && <p><span className="text-neutral-400">{t("assetManager.image.surface")}: </span>{surfaceLabel(image.surface)}</p>}
    {image.type === "decal" && <p><span className="text-neutral-400">{t("assetManager.normalForce")}: </span>{(image.normalStrength ?? 1).toFixed(2)}×</p>}
    {image.pickup && <>
      <AttachmentGripPicker url={image.url} value={image.pickup.grip ?? image.grip}/>
      {!builtin && <p>{t("assetManager.pickup.category")}: {t(`assetManager.pickup.${image.pickup.category}`)}</p>}
      {image.pickup.icon && <p>{t("assetManager.pickup.ownIcon")}: <img className="inline h-10 w-10 object-contain" src={image.pickup.icon} alt=""/></p>}
      <p>{t("assetManager.pickup.height")}: {image.pickup.height}</p>
      <p>{t("assetManager.pickup.glow")}: {image.pickup.glow}</p>
      {!builtin && <p>{t("assetManager.pickup.value")}: {pickupValue(image.pickup.value, image.pickup.category)} cr</p>}
    </>}
    {image.surfaceUrl && mask && <div>{t("assetManager.surface")}<MapEye name={t("assetManager.surface")} hidden={mask.hidden("surface")} onToggle={() => mask.toggle("surface")}/></div>}
    {image.surfaceUrl && <img className="h-20 object-contain" src={image.surfaceUrl} alt={t("assetManager.builtin.chooseSurface")}/>}
    {editable ? <details open {...toned("teal")} className="tone-boxed min-w-0 p-2" {...searchAnchor("assetManager.image.maps")}>
      <summary className="cursor-pointer font-semibold">{t("assetManager.mapsEditable")}</summary>
      <fieldset className="mt-2 min-w-0" disabled={reviving || aiRunning}>
        <ChannelCards editor={mapEditor} channels={mapEditor.channels.filter(channel => channel !== "diffuse")} mask={mask} urls={urls} onAiRunning={setAiRunning}/>
      </fieldset>
    </details> : (["depth", "normal", "emissive"] as const).map(channel => {
      const url = urls[channel];
      return url && <div key={channel}><strong>{t(`assetManager.row.${channel}`)}</strong><img className="h-20 w-full object-contain" src={url} alt=""/></div>;
    })}
    <p><span className="text-neutral-400">{t("assetManager.world")}: </span>{t(image.world === "fantasy" ? "assetManager.fantasy" : "assetManager.scifi")}</p>
    <p><span className="text-neutral-400">{t("assetManager.image.size")}: </span>{image.width} × {image.height}</p>
    <p className="min-w-0"><span className="text-neutral-400">{t("assetManager.image.id")}: </span><code className="break-all text-xs text-neutral-400">{image.id}</code></p>
    {!builtin && publishedUuid(image) && <AssetDeleteControls target={{ kind: image.type, id: image.id, world: image.world }} name={image.name}
      published disabled={reviving} onError={onError} onNotice={onNotice}/>}
  </div>;
}

export function ImageAssetInspector({ draft, image, pickupPreview, mask, onError, onRevised, onNotice }: {
  draft?: ImageDraft;
  image?: SharedImage;
  pickupPreview?: MaterialMaps;
  // shows and hides the maps in the 3D preview (a still has none)
  mask?: MapMask;
  onError: (message: string) => void;
  // a published pickup / decal was turned into a draft to edit (the list selects it)
  onRevised?: (id: string) => void;
  onNotice?: (message: string) => void;
}) {
  const auth = useSharedAuth();
  const drafts = useImageDrafts();
  const [busy, setBusy] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [signIn, setSignIn] = useState(false);
  // Always read the stored copy: a prop from the list can be one edit behind.
  const current = draft ? drafts.find(saved => saved.id === draft.id) : undefined;
  const preview = useImageDraftPreview(current);
  const packedSurface = useBlobUrl(current?.channelMaps?.surface);
  const stillMaps = useImageDraftMaps(current?.type === "portrait" || current?.type === "sky" ? current : undefined, onError);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setStatus("");
    try { await action(); }
    catch (error) { onError(errorText(error)); }
    finally { setBusy(false); }
  }

  const latest = () => current ? getImageDrafts().find(saved => saved.id === current.id) : undefined;
  async function change(patch: Partial<ImageDraft>) {
    const base = latest();
    if (!base) return;
    await saveImageDraft({ ...base, ...patch, unchanged: false });
  }
  // Field edits save themselves; they must not disable the input mid-keystroke.
  function autosave(patch: Partial<ImageDraft>) {
    void change(patch).catch(error => onError(errorText(error)));
  }
  function autosaveTransparency(patch: Partial<Transparency>) {
    const base = latest();
    if (base) autosave({ transparency: { ...base.transparency, ...patch } });
  }
  function autosavePickup(patch: Partial<PickupAppearance>) {
    const base = latest();
    if (base) autosave({ pickup: { ...(base.pickup ?? DEFAULT_PICKUP), ...patch } });
  }

  // the backpack's own picture: scaled down to icon size and kept inside the pickup's data
  function chooseIcon(file: File) {
    return run(async () => {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 96 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      autosavePickup({ icon: canvas.toDataURL("image/webp", 0.9) });
    });
  }

  async function chooseFile(file: File) {
    await run(async () => {
      if (!current) return;
      if (current.type === "sky") {
        const { png, width, height } = await readSkyFile(file);
        await change({ png, channelMaps: undefined, name: latest()?.name.trim() || skyNameFromFile(file.name) });
        setStatus(t("sky.uploaded", { width, height }));
      } else {
        await change(await imageDiffuseUpload(latest() ?? current, file));
        setStatus(t("assetManager.image.saved"));
      }
    });
  }

  function chooseSurfaceMap(file: File) {
    return run(async () => {
      const base = latest();
      const channelMaps = base && await putMap(base, "surface", file);
      if (channelMaps && latest()?.png === base.png) await change({ channelMaps });
    });
  }

  async function save() {
    const base = latest();
    if (!base) return;
    await run(async () => {
      await saveImageDraft(base);
      setStatus(t("assetManager.image.saved"));
    });
  }

  async function publish() {
    const base = latest();
    if (!base) return;
    await run(async () => {
      if (await publishImage(base)) {
        setStatus(t("assetManager.image.published"));
        onNotice?.(t("assetManager.image.published"));
      }
    });
  }

  function startPublish() {
    if (!sharedConfigured) { onError(t("assetManager.notConfigured")); return; }
    if (!auth.token) { setSignIn(true); return; }
    void publish();
  }

  if (!current) {
    if (image) return <PublishedDetails image={image} mask={mask} onError={onError} onRevised={onRevised} onNotice={onNotice}/>;
    return <p className="text-sm text-neutral-400" style={neutralStyle}>{t("assetManager.image.selectHint")}</p>;
  }

  const bar = current.builtin && <BuiltinDraftBar restore={current.builtin.restore} busy={busy || aiRunning}
    disabled={!current.builtin.restore && (!current.png || !current.name.trim())} onPublish={startPublish}
    onDiscard={() => void run(() => discardImageDraft(current.id))}/>;
  const signInDialog = signIn && <SignInPopover className="fixed left-1/2 top-24 z-30 -translate-x-1/2"
    onDone={() => { setSignIn(false); void publish(); }} onCancel={() => setSignIn(false)} onError={onError}/>;
  if (current.builtin?.restore) {
    const repo = builtinImage(current.id, true);
    return <>{bar}{repo && <img className="max-h-52 object-contain" src={repo.url} alt={repo.name}/>}{signInDialog}</>;
  }

  const purpose = current.purpose ?? "portrait";
  const pickup = current.pickup ?? DEFAULT_PICKUP;
  const locked = busy || aiRunning;
  // the maps for the shared channel UI: an uploaded map overrides, none = switched off, otherwise Auto (made from the diffuse)
  const slot = (key: MapKey) => {
    const maps = current.channelMaps;
    if (key === "diffuse") return { mode: "uploaded" as const, has: !!current.png };
    const blob = isOwnMap(key) ? maps?.[key] : undefined;
    const off = key === "emissive" || (key === "normal" ? maps?.normalOff : maps?.depthOff);
    return { mode: blob ? "uploaded" as const : off ? "none" as const : "auto" as const, has: !!blob };
  };
  const pickupEditor = imageChannelEditor({
    type: current.type, view: { pixelArt: true, transparency: current.transparency, slot },
    aiDepth: !!current.channelMaps?.aiDepth, busy, get: async () => latest(), save: change,
    diffuse: async () => current.png, run, chooseDiffuse: chooseFile, onError,
  });
  return <div className="relative flex min-w-0 flex-col gap-2 text-sm" style={neutralStyle}>
    {bar}
    <fieldset className="flex min-w-0 flex-col gap-2" disabled={locked}>
    <label className="flex min-w-0 flex-col gap-1">{t("assetManager.image.name")}
      <input className={field} value={current.name} maxLength={100}
        onChange={event => autosave({ name: event.target.value })}/>
    </label>

    {current.type === "decal"
      ? <KindChoice label={t("assetManager.image.surface")} value={current.surface ?? (current.builtin ? "" : "wall")}
          options={[
            ...(current.builtin ? [{ value: "", label: t("assetManager.builtin.allDecalSurfaces") }] : []),
            ...(["wall", "floor", "ceiling"] as const).map(value => ({ value, label: surfaceLabel(value) })),
          ]}
          onChange={value => autosave({ surface: value ? value as DecalSurfaceKind : undefined })}/>
      : current.type === "portrait" && <KindChoice label={t("assetManager.image.purpose")} value={purpose}
          options={(["loading", "portrait", "room"] as const).map(value => ({ value, label: purposeLabel(value) }))}
          onChange={value => autosave({ purpose: value as ImagePurpose })}/>}

    {current.type === "item" && !current.builtin && <>
      <KindChoice label={t("assetManager.pickup.category")} value={pickup.category}
        options={ITEM_CATEGORIES.map(value => ({ value, label: t(`assetManager.pickup.${value}`) }))}
        onChange={category => autosavePickup({ category: category as PickupAppearance["category"] })}/>
    </>}
    {current.type === "sky"
      ? <SkyDraftFields draft={current} busy={busy} change={change} run={run} onStatus={setStatus}/>
      : preview && <img className="max-h-40 max-w-full self-start object-contain" src={preview} alt={current.name}/>}
    </fieldset>
    <details open {...toned("teal")} className="tone-boxed p-2 min-w-0" {...searchAnchor("assetManager.image.maps")}>
      <summary className="cursor-pointer font-semibold">{t("assetManager.mapsEditable")}</summary>
      <fieldset className="mt-2 min-w-0" disabled={locked}>
        <ChannelCards editor={pickupEditor} channels={["diffuse"]} mask={mask} urls={pickupPreview ?? stillMaps ?? {}}/>
        {current.type === "sky" && <p className="text-xs text-neutral-400">{t("sky.formatHint")}</p>}
      </fieldset>
      <fieldset className="mt-2 min-w-0" disabled={busy || !current.png}>
        <ChannelCards editor={pickupEditor} channels={current.type === "decal" ? ["depth", "normal", "emissive"] : ["depth", "normal"]} mask={mask} urls={pickupPreview ?? stillMaps ?? {}} onAiRunning={setAiRunning}/>
        {current.type === "decal" && <div className="mt-2 grid grid-cols-1 gap-1">
          <label title={t("assetManager.decalNormalHint")}>{t("assetManager.normalForce")}: <strong>{(current.normalStrength ?? 1).toFixed(2)}×</strong>
            <input className="block w-full" type="range" min="0" max={MAX_DECAL_NORMAL} step="0.05" value={current.normalStrength ?? 1}
              onChange={event => autosave({ normalStrength: +event.target.value })}/>
          </label>
          <p className="text-xs text-neutral-400">{t("assetManager.decalNormalHint")}</p>
          {packedSurface && mask && <div>{t("assetManager.surface")}<MapEye name={t("assetManager.surface")} hidden={mask.hidden("surface")} onToggle={() => mask.toggle("surface")}/></div>}
          {packedSurface && <img className="h-16 object-contain" src={packedSurface} alt={t("assetManager.surface")}/>}
          <label>{t("assetManager.builtin.chooseSurface")}
            <input type="file" accept="image/png" className="block w-full min-w-0" onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void chooseSurfaceMap(file);
            }}/>
          </label>
          {packedSurface && <button type="button" className={`${BUTTON} ${idle} self-start`}
            onClick={() => void run(() => change({ channelMaps: { ...latest()?.channelMaps, surface: undefined } }))}>{t("assetManager.remove")}</button>}
        </div>}
      </fieldset>
    </details>
    <fieldset className="flex min-w-0 flex-col gap-2" disabled={locked}>
    {current.type === "item" && <>
      <div className="flex min-w-0 flex-col gap-1">
        <span>{t("assetManager.pickup.ownIcon")}</span>
        {pickup.icon && <img className="h-16 w-16 self-start object-contain" src={pickup.icon} alt={t("assetManager.pickup.ownIcon")}/>}
        <input type="file" accept="image/png,image/webp,image/jpeg" className="block w-full min-w-0" aria-label={t("assetManager.pickup.ownIcon")}
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void chooseIcon(file);
          }}/>
        {pickup.icon && <button type="button" className={`${BUTTON} ${idle} self-start`}
          onClick={() => autosavePickup({ icon: undefined })}>{t("assetManager.remove")}</button>}
        <p className="text-xs text-neutral-400">{t("assetManager.pickup.ownIconHint")}</p>
      </div>
      <NumberField label={t("assetManager.pickup.height")} min={0.03} max={2} step={0.01}
        value={pickup.height} defaultValue={DEFAULT_PICKUP.height} onChange={height => autosavePickup({ height })}/>
      <AttachmentGripPicker url={preview} value={pickup.grip ?? current.grip} disabled={locked}
        onChange={grip => {
          const base = latest();
          if (base) autosave({ grip: undefined, pickup: { ...(base.pickup ?? DEFAULT_PICKUP), grip } });
        }}/>
      <NumberField label={t("assetManager.pickup.glow")} min={0} max={2} step={0.05}
        value={pickup.glow} defaultValue={DEFAULT_PICKUP.glow} onChange={glow => autosavePickup({ glow })}/>
      {!current.builtin && <div className="flex min-w-0 flex-col gap-1" title={t("assetManager.pickup.valueHint")}>
        <NumberField label={t("assetManager.pickup.value")} min={0} max={MAX_PICKUP_VALUE} step={1} unit="cr"
          value={pickupValue(pickup.value, pickup.category)} defaultValue={categoryValue(pickup.category)}
          disabled={pickup.value === undefined} onChange={value => autosavePickup({ value })}/>
        <label className="flex items-center gap-1 text-xs text-neutral-300">
          <input type="checkbox" checked={pickup.value === undefined}
            onChange={event => autosavePickup({ value: event.target.checked ? undefined : categoryValue(pickup.category) })}/>
          {t("assetManager.pickup.valueAuto", { n: categoryValue(pickup.category) })}
        </label>
      </div>}
    </>}

    {current.type !== "sky" && <KindChoice label={t("assetManager.image.transparency")} value={current.transparency.source}
      options={[
        { value: "alpha", label: t("assetManager.image.alpha") },
        { value: "colorKey", label: t("assetManager.image.colorKey") },
        { value: "none", label: t("assetManager.image.none") },
      ]}
      onChange={value => autosaveTransparency({ source: value as Transparency["source"] })}/>}
    {current.type !== "sky" && current.transparency.source === "colorKey" && <label className="flex items-center gap-2">{t("assetManager.image.colorKey")}
      <input type="color" value={current.transparency.colorKey}
        onChange={event => autosaveTransparency({ colorKey: event.target.value })}/>
    </label>}
    </fieldset>

    {!current.builtin && <><div className="flex flex-wrap gap-1">
      <button type="button" className={`${BUTTON} ${idle}`} disabled={locked} onClick={() => void save()}>{t("assetManager.image.saveDraft")}</button>
      <PublishSlot><button type="button" className={`${BUTTON} ${idle}`} disabled={locked} onClick={startPublish}>{t("assetManager.image.publish")}</button></PublishSlot>

    </div>

    <AssetDeleteControls target={{ kind: current.type, id: current.id, world: current.world }}
      name={current.name || t("assetManager.untitled")} removeDraft={() => discardImageDraft(current.id)}
      published={!!sharedImage(current.id)} disabled={locked} onError={onError} onNotice={onNotice}/></>}

    <output aria-live="polite" className="min-h-5 text-xs text-neutral-300">
      {busy ? t("assetManager.image.working") : status || t("assetManager.image.statusDraft")}
    </output>

    {signInDialog}
  </div>;
}

// The old full-screen entry point, kept so the Asset Manager keeps compiling
// until its layout mounts the inspector in the properties panel directly.
export function ImageAssetsPanel({ onBack }: { onBack: () => void }) {
  const drafts = useImageDrafts();
  const [selected, setSelected] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const draft = selected ? drafts.find(item => item.id === selected) : undefined;

  async function create(type: SharedImageType) {
    setBusy(true);
    setError("");
    try { setSelected((await createImageDraft(activeWorld(), type)).id); }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  return <section className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-2" style={neutralStyle}>
    <div className="flex flex-wrap items-center gap-1">
      <button type="button" className={`${BUTTON} ${idle}`} onClick={onBack}>{t("assetManager.image.back")}</button>
      <button type="button" className={`${BUTTON} ${idle}`} disabled={busy} onClick={() => void create("portrait")}>
        {t("assetManager.image.newDraft")} · {t("assetManager.image.portrait")}
      </button>
      <button type="button" className={`${BUTTON} ${idle}`} disabled={busy} onClick={() => void create("decal")}>
        {t("assetManager.image.newDraft")} · {t("assetManager.image.decal")}
      </button>
    </div>
    {drafts.length > 0 && <div className="flex flex-wrap gap-1">
      {drafts.map(item => <button key={item.id} type="button" aria-pressed={item.id === selected}
        className={`${BUTTON} ${item.id === selected ? active : idle}`}
        onClick={() => setSelected(item.id)}>{item.name || t("assetManager.image.newDraft")}</button>)}
    </div>}
    <ImageAssetInspector draft={draft} onError={setError}/>
    <output aria-live="polite" className="text-sm text-neutral-300">{busy ? t("assetManager.image.working") : error}</output>
  </section>;
}
