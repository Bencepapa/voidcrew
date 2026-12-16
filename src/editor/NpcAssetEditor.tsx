import { ActorStatsFields } from "./ActorStatsFields";
import { sharedBaseType } from "./sharedActors";
import { toned } from "./groupTones";
import { AssetDeleteControls } from "./AssetDeleteControls";
import { ACTOR_TYPES } from "../game/actors";
import { readActorSockets } from "../game/actorAttachments";
import { useEffect, useId, useMemo, useState } from "react";
import { checkActorDraftPublication } from "../game/actorDraftPublish";
import { rolesOf, sequencesOf } from "../game/actorSequences";
import { ACTOR_VIEW_SECTORS, sheetLayout } from "../game/actorSheets";
import { t, useLang } from "../i18n";
import { ActorAlignment } from "./ActorAlignment";
import { ActorAttachmentFields } from "./ActorAttachmentFields";
import { NpcElevationField, NpcSizeField } from "./NpcSizeField";
import { ChannelCards, useBlobUrl } from "./ChannelControls";
import type { ChannelEditor } from "./channelEditor";
import { decode, MAX_PNG_BYTES } from "./imageTools";
import { ACTOR_HEIGHT_MAX, ACTOR_HEIGHT_MIN } from "../game/sharedActorDefinition";
import { repackFiles } from "./sheetRepack";
import { RowSequenceFields } from "./RowSequenceFields";
import { OneRowActorFields } from "./OneRowActorFields";
import { oneRowPreset, validOneRowActor } from "../game/oneRowActor";
import { SheetSlicer } from "./SheetSlicer";
import type { SheetSlicing } from "./sheetSlicing";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import {
  actorDiffuse, actorGridValid, actorPublishIssueText, alignActorFrames, defaultActorDirections, discardActorDraft, importActorSheet,
  MAX_ACTOR_COLUMNS, MAX_ACTOR_ROWS, publishActor, saveActorDraft, type ActorDraft,
} from "./sharedActors";
import { errorText, SignInPopover } from "./TexturePanel";

const button = "rounded-sm border border-neutral-700 bg-neutral-800 px-2 py-1 hover:bg-neutral-700 disabled:opacity-50";
const field = "rounded-sm border border-neutral-700 bg-neutral-900 px-2 py-1";

export function NpcAssetEditor({ initial, onBack, onPublished }: {
  initial: ActorDraft;
  onBack: () => void;
  onPublished: (webpRefused: boolean) => void;
}) {
  useLang();
  const [draft, setDraft] = useState(initial);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const [status, setStatus] = useState("");
  const [checkSockets, setCheckSockets] = useState(false);
  const [error, setError] = useState("");
  const publishHint = useId();
  const { diffuse, transparency, cols, roles } = draft;
  const layout = useMemo(() => ({ ...sheetLayout(cols, roles, draft.directions, draft.sequences), oneRow: draft.oneRow }), [cols, roles, draft.directions, draft.sequences, draft.oneRow]);
  const validGrid = actorGridValid(draft.width, draft.height, cols, roles.length);
  const { issues } = useMemo(() => checkActorDraftPublication(draft), [draft]);
  const publishReasons = issues.map(issue => actorPublishIssueText(issue, draft));
  if (!sharedConfigured) publishReasons.push(t("assetManager.notConfigured"));
  // what the grid adjuster cuts: the stored original, else the sheet as it is with its transparency
  const sliceVersion = useMemo(() => ({}), [draft.source?.diffuse ?? diffuse, draft.source ? null : transparency]);
  const change = (patch: Partial<ActorDraft>) => { setDraft(current => ({ ...current, ...patch })); setStatus(""); };

  useEffect(() => {
    setImage(null);
    if (!diffuse) return;
    let live = true;
    let url: string | undefined;
    void actorDiffuse({ diffuse, transparency }).then(blob => {
      if (!live || !blob) return;
      url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { if (live) setImage(img); };
      img.onerror = () => { if (live) setError(t("assetManager.npcSheet.loadError")); };
      img.src = url;
    }).catch(reason => { if (live) setError(errorText(reason)); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [diffuse, transparency]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setStatus("");
    try { await action(); }
    catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  }

  function importSheet(file: File, normal: boolean) {
    return run(async () => {
      const { png, width, height } = await importActorSheet(file);
      if (normal) {
        if (width !== draft.width || height !== draft.height) throw new Error(t("assetManager.npcSheet.normalSize"));
        change({ normal: png, source: undefined });
      } else {
        change({ diffuse: png, width, height, offsets: [], source: undefined, mask: width === draft.width && height === draft.height ? draft.mask : null, normal: width === draft.width && height === draft.height ? draft.normal : null });
        setCheckSockets(!!draft.sockets?.length);
      }
    });
  }

  // the sheet's normal map for the shared channel UI: a sprite sheet is drawn as a billboard (shaded by its normal map, no
  // relief), so it has a normal only: Uploaded / None, and the AI run makes the normal and drops the depth
  const normalUrl = useBlobUrl(draft.normal);
  const maskUrl = useBlobUrl(draft.mask ?? null);
  const channelEditor: ChannelEditor = {
    view: { pixelArt: false, transparency, slot: key => key === "diffuse" ? { mode: "uploaded", has: !!diffuse } : { mode: draft.normal ? "uploaded" : "none", has: !!draft.normal } },
    busy, aiDepth: false, channels: ["normal"], accept: "image/png,image/webp",
    modes: key => key === "normal" ? ["uploaded", "none"] : ["uploaded"],
    chooseFile: (key, file) => key === "normal" ? importSheet(file, true) : Promise.resolve(),
    setMode: (key, mode, open) => {
      if (key !== "normal") return;
      if (mode === "uploaded") { if (!draft.normal) open?.(); }
      else change({ normal: null, source: undefined });
    },
    remove: async key => { if (key === "normal") change({ normal: null, source: undefined }); },
    diffuseBlob: () => actorDiffuse(draft),
    applyAiMaps: async (_depth, normal) => {
      if (normal && normal.size > MAX_PNG_BYTES) throw new Error(t("assetManager.npcSheet.fileError"));
      if (normal) change({ normal, source: undefined });
    },
    onError: setError,
  };

  async function applySlicing(slicing: SheetSlicing) {
    const from = draft.source ?? { diffuse: draft.diffuse!, normal: draft.normal, mask: draft.mask, transparency };
    const diffuse = (await actorDiffuse(from))!;
    const out = await repackFiles({ diffuse, normal: from.normal, mask: from.mask }, slicing);
    // (the figure keeps its size on the map when its cell grows or shrinks)
    const grown = out.cell[1] / (draft.height / roles.length);
    const worldHeight = Math.min(ACTOR_HEIGHT_MAX, Math.max(ACTOR_HEIGHT_MIN, Math.round(draft.worldHeight * grown * 100) / 100));
    change({
      diffuse: out.diffuse, normal: out.normal, mask: out.mask, width: out.width, height: out.height, offsets: [], worldHeight,
      transparency: { ...transparency, source: "alpha" }, source: { ...from, slicing },
    });
    setCheckSockets(!!draft.sockets?.length);
  }

  function resizeGrid(nextCols: number, nextRows: number) {
    const nextRoles = Array.from({ length: nextRows }, (_, i) => roles[i] ?? "unused");
    if (!nextRoles.includes("idle")) nextRoles[0] = "idle";
    const sequences = draft.sequences && Object.fromEntries(Object.entries(draft.sequences)
      .map(([role, rows]) => [role, rows.filter(row => row < nextRows)]).filter(([, rows]) => rows.length));
    if (sequences && !sequences.idle) sequences.idle = [nextRoles.indexOf("idle")];
    change({
      sequences,
      cols: nextCols, roles: nextRoles, offsets: [],
      sockets: readActorSockets(draft.sockets, { cols: nextCols, rows: nextRows }),
      directions: cols === nextCols ? draft.directions : defaultActorDirections(nextCols),
      oneRow: nextRows === 1 && (roles.length !== 1 || draft.oneRow)
        ? validOneRowActor(draft.oneRow, nextCols) && JSON.stringify(draft.oneRow) !== JSON.stringify(oneRowPreset(cols))
          ? draft.oneRow : oneRowPreset(nextCols)
        : undefined,
    });
  }

  function publish() {
    if (!sharedConfigured) { setError(t("assetManager.notConfigured")); return; }
    if (!sharedToken()) { setSignIn(true); return; }
    void run(async () => {
      await saveActorDraft(draft);
      onPublished((await publishActor(draft)).webpRefused);
    });
  }

  return <div className="flex min-h-0 flex-col gap-3 overflow-auto text-xs">
    <header className="sticky top-0 z-10 flex shrink-0 flex-wrap items-center gap-2 border-b border-neutral-700 bg-neutral-950 pb-2">
      <button className={button} disabled={busy || signIn} onClick={() => void run(async () => {
        if (draft !== initial) await saveActorDraft(draft);
        onBack();
      })}>{t("assetManager.npcSheet.back")}</button>
      <strong className="mr-auto text-sm">{t("assetManager.npcSheet.title")}</strong>
      <button className={button} disabled={busy || signIn} onClick={() => void run(async () => {
        await saveActorDraft(draft);
        setStatus(t("assetManager.npcSheet.saved"));
      })}>{t("assetManager.image.saveDraft")}</button>
      <span className="publish-slot">
        <button className={button} disabled={busy || signIn || !!publishReasons.length}
          aria-describedby={publishReasons.length ? publishHint : undefined} onClick={publish}>
          {t("assetManager.image.publish")}
        </button>
      </span>
      <AssetDeleteControls key={draft.id} target={{ kind: "actor", id: draft.id, world: draft.world }}
        name={draft.name || t("assetManager.untitled")} published={!!ACTOR_TYPES[draft.id]} disabled={busy || signIn}
        removeDraft={async () => { await discardActorDraft(draft.id); onBack(); }} onError={setError}/>
      <div id={publishHint} role="status" className="basis-full text-right text-amber-300" hidden={!publishReasons.length}>
        {publishReasons.map(reason => <div key={reason}>{reason}</div>)}
      </div>
    </header>
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {checkSockets && !!draft.sockets?.length && <p role="status" className="text-amber-300">{t("assetManager.npcSheet.checkSockets")}</p>}
    {status && <p role="status" className="text-green-300">{status}</p>}
    {signIn && <SignInPopover className="fixed left-1/2 top-24 -translate-x-1/2"
      onDone={() => { setSignIn(false); publish(); }} onCancel={() => setSignIn(false)} onError={setError}/>}
    <fieldset disabled={busy || signIn} {...toned("red")} className="p-2">
      <legend className="px-1 font-semibold">{t("assetManager.npcSheet.setup")}</legend>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2">{t("assetManager.nameLabel")}
          <input className={field} value={draft.name} maxLength={100} onChange={e => change({ name: e.target.value })}/>
        </label>
        <label className="flex items-center gap-2">{t("assetManager.npcSheet.diffuse")}
          <input type="file" accept="image/png,image/webp" onChange={e => {
            const file = e.target.files?.[0]; e.target.value = "";
            if (file) void importSheet(file, false);
          }}/>
        </label>
        <label className="flex items-center gap-2">{t("assetManager.npcSheet.transparency")}
          <select className={field} value={transparency.source} onChange={e =>
            change({ transparency: { ...transparency, source: e.target.value === "colorKey" ? "colorKey" : "alpha" } })}>
            <option value="alpha">{t("assetManager.npcSheet.alpha")}</option>
            <option value="colorKey">{t("assetManager.npcSheet.colorKey")}</option>
          </select>
        </label>
        {transparency.source === "colorKey" && <input type="color" aria-label={t("assetManager.npcSheet.colorKey")}
          value={transparency.colorKey} onChange={e => change({ transparency: { ...transparency, colorKey: e.target.value } })}/>}
        <label className="flex items-center gap-2">{t("assetManager.npcSheet.columns")}
          <select className={field} value={cols} onChange={e => resizeGrid(Number(e.target.value), roles.length)}>
            {Array.from({ length: MAX_ACTOR_COLUMNS }, (_, i) => <option key={i}>{i + 1}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2">{t("assetManager.npcSheet.rows")}
          <select className={field} value={roles.length} onChange={e => resizeGrid(cols, Number(e.target.value))}>
            {Array.from({ length: MAX_ACTOR_ROWS }, (_, i) => <option key={i}>{i + 1}</option>)}
          </select>
        </label>
        <NpcSizeField value={draft.worldHeight} onChange={worldHeight => change({ worldHeight })}/>
        <NpcElevationField value={draft.elevation ?? 0} onChange={elevation => change({ elevation })}/>
        <label className="flex items-center gap-2" title={t("assetManager.npcSheet.neutralHint")}>
          <input type="checkbox" checked={!!draft.neutral} onChange={e => change({ neutral: e.target.checked })}/>
          {t("assetManager.npcSheet.neutral")}
        </label>
        <label className="flex items-center gap-2" title={t("assetManager.npcSheet.wideHint")}>
          <input type="checkbox" checked={!!draft.wide} onChange={e => change({ wide: e.target.checked })}/>
          {t("assetManager.npcSheet.wide")}
        </label>
        <label className="flex items-center gap-2" title={t("assetManager.npcSheet.ambientHint")}>
          <input type="checkbox" checked={!!draft.ambient} onChange={e => change({ ambient: e.target.checked })}/>
          {t("assetManager.npcSheet.ambient")}
        </label>
      </div>
      <div className="mt-2 max-w-md">
        <ActorStatsFields id={draft.id} value={draft.stats} base={sharedBaseType(draft)} flags={draft}
          onChange={stats => change({ stats })}/>
      </div>
      <p className="mt-2 text-neutral-400">{t("assetManager.npcSheet.gridHint")}</p>
      {diffuse && <p className={"mt-1 " + (validGrid ? "text-neutral-400" : "text-amber-300")}>
        {draft.width} × {draft.height} px · {validGrid
          ? t("assetManager.npcSheet.cell", { w: draft.width / cols, h: draft.height / roles.length })
          : t("assetManager.npcSheet.gridError")}
      </p>}
    </fieldset>
    <details open {...toned("teal")} className="tone-boxed max-w-md p-2">
      <summary {...toned("teal")} className="tone-boxed cursor-pointer font-semibold">{t("assetManager.mapsEditable")}</summary>
      <fieldset disabled={busy || signIn || !diffuse} className="mt-2 min-w-0">
        <ChannelCards editor={channelEditor} channels={["normal"]} urls={{ normal: normalUrl }}/>
      </fieldset>
      <p className="mt-1 text-neutral-400">{t("assetManager.npcSheet.mapsHint")}</p>
    </details>
    <div className="flex flex-wrap gap-2">
      <details {...toned("navy")} className="tone-boxed max-w-full flex-1 p-2">
        <summary {...toned("navy")} className="tone-boxed cursor-pointer font-semibold">{t("assetManager.npcSheet.roles")}</summary>
        <fieldset disabled={busy || signIn} className="mt-2">
          {roles.length === 1 && <OneRowActorFields layout={draft.oneRow} cols={cols} image={image} onChange={oneRow => change({ oneRow })} />}
          {!draft.oneRow && <RowSequenceFields layout={layout} onChange={next => {
            const sequences = sequencesOf(next);
            change({ sequences, roles: rolesOf(sequences, roles.length) });
          }}/>}
        </fieldset>
      </details>
      <details hidden={!!draft.oneRow} {...toned("olive")} className="tone-boxed max-w-full flex-1 p-2">
        <summary {...toned("olive")} className="tone-boxed cursor-pointer font-semibold">{t("assetManager.npcSheet.directions")}</summary>
        <fieldset disabled={busy || signIn} className="mt-2 flex flex-wrap items-center gap-2">
          {draft.directions.map((dir, i) => {
            const setView = (patch: Partial<typeof dir>) => change({
              directions: draft.directions.map((view, index) => index === i ? { ...view, ...patch } : view),
            });
            const direction = t(`assetManager.npcSheet.direction.${ACTOR_VIEW_SECTORS[i]}`);
            return <div key={i} className="flex items-center gap-2">
              <label className="flex items-center gap-1">{direction}
                <select className={field} value={dir.col} onChange={e => setView({ col: Number(e.target.value) })}>
                  {Array.from({ length: cols }, (_, index) => <option key={index} value={index}>{index + 1}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={dir.mirror} onChange={e => setView({ mirror: e.target.checked })}/>
                {t("assetManager.npcSheet.mirror")}
              </label>
            </div>;
          })}
        </fieldset>
      </details>
    </div>
    {diffuse && <SheetSlicer cols={cols} rows={roles.length} disabled={busy || signIn} version={sliceVersion}
      load={async () => ({
        image: (await actorDiffuse(draft.source ?? { diffuse, transparency }))!, initial: draft.source?.slicing,
      })}
      onApply={applySlicing}/>}
    {validGrid && image && <>
      <div><button className={button} disabled={busy || signIn} onClick={() => {
        if (draft.offsets.some(([x, y]) => x || y) && !window.confirm(t("assetManager.npcSheet.alignConfirm"))) return;
        void run(async () => {
          const blob = await actorDiffuse(draft);
          if (blob) change({ offsets: alignActorFrames(await decode(blob), cols, roles.length) });
        });
      }}>{t("assetManager.npcSheet.align")}</button></div>
      <ActorAlignment key={`${cols}x${roles.length}`} image={image} layout={layout} offsets={draft.offsets}
        onOffsetsChange={offsets => { if (!busy && !signIn) change({ offsets }); }}/>
      <ActorAttachmentFields image={image} layout={{ ...layout, cellAspect: (image.width / cols) / (image.height / roles.length) }}
        offsets={draft.offsets} world={draft.world} worldHeight={draft.worldHeight}
        value={draft} disabled={busy || signIn} onChange={change}
        maskUrl={maskUrl} onMask={mask => change({ mask, source: undefined })}/>
    </>}
  </div>;
}
