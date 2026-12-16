import { toned } from "./groupTones";
import { useEffect, useState } from "react";
import {
  actorGridAllowsZones, readActorAppearance, resizeActorLayout, type ActorAppearance,
} from "../game/builtinActorAppearance";
import { ACTOR_VIEW_SECTORS, defaultActorView, type ActorSheetLayout } from "../game/actorSheets";
import { ACTOR_TYPES } from "../game/actors";
import { actorSize } from "../game/actorSize";
import { assetWorld } from "../game/worlds";
import { t } from "../i18n";
import { actorSheetFiles } from "../render/actorSheetFiles";
import { ActorAlignment } from "./ActorAlignment";
import { ActorAttachmentFields } from "./ActorAttachmentFields";
import { ActorStatsFields } from "./ActorStatsFields";
import { NpcElevationField, NpcSizeField } from "./NpcSizeField";
import { BuiltinDefinitionActions, useBuiltinDefinitions } from "./BuiltinDefinitionActions";
import { builtinActorDraft, builtinActorRepo, newBuiltinActorDraft, saveBuiltinDefinitionDraft } from "./builtinDefinitionState";
import { importActorSheet } from "./sharedActors";
import { ACTOR_HEIGHT_MAX, ACTOR_HEIGHT_MIN } from "../game/sharedActorDefinition";
import { repackFiles } from "./sheetRepack";
import { ChannelCards } from "./ChannelControls";
import type { ChannelEditor } from "./channelEditor";
import { MAX_PNG_BYTES } from "./imageTools";
import { RowSequenceFields } from "./RowSequenceFields";
import { SheetSlicer } from "./SheetSlicer";
import { evenSlicing, type SheetSlicing } from "./sheetSlicing";
import { errorText } from "./TexturePanel";

const field = "rounded border border-neutral-700 bg-neutral-900 px-2 py-1";

export function BuiltinActorFields({ id }: { id: string }) {
  useBuiltinDefinitions();
  const type = ACTOR_TYPES[id];
  const draft = builtinActorDraft(id);
  const draftOrCurrent = draft ?? newBuiltinActorDraft(id);
  const { appearance } = draftOrCurrent;
  const { layout, alignment } = appearance;
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState("");
  const [checkSockets, setCheckSockets] = useState(false);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const files = actorSheetFiles(type);
  useEffect(() => {
    const img = new Image();
    setImage(null);
    img.onload = () => setImage(img);
    img.onerror = () => setError(t("assetManager.npcSheet.loadError"));
    img.src = files.diffuse;
    return () => { img.onload = null; img.onerror = null; };
  }, [files.diffuse]);

  const change = (patch: Partial<ActorAppearance>) => {
    const current = builtinActorDraft(id) ?? newBuiltinActorDraft(id);
    setError("");
    void saveBuiltinDefinitionDraft({ ...current, appearance: { ...current.appearance, ...patch } })
      .catch(reason => setError(errorText(reason)));
  };
  const gridFits = (width: number, height: number, grid: ActorSheetLayout) =>
    width % grid.cols === 0 && height % grid.rows === 0;
  const gridChanged = draft && (draft.appearance.layout.cols !== builtinActorRepo(id).cols ||
    draft.appearance.layout.rows !== builtinActorRepo(id).rows || draft.replacements.diffuse);
  const valid = !!readActorAppearance(appearance) && !!image &&
    (!gridChanged || gridFits(image.width, image.height, layout));

  function changeGrid(cols: number, rows: number) {
    const { sockets, ...next } = resizeActorLayout({ ...layout, sockets: appearance.sockets }, cols, rows);
    if (!actorGridAllowsZones(builtinActorRepo(id), next)) {
      setError(t("assetManager.builtin.actorZones"));
      return;
    }
    const current = builtinActorDraft(id) ?? newBuiltinActorDraft(id);
    setError("");
    void saveBuiltinDefinitionDraft({
      ...current, appearance: { ...appearance, layout: next, sockets, alignment: undefined },
      sources: { ...current.sources, emissive: undefined },
    }).catch(reason => setError(errorText(reason)));
  }

  async function importSheet(file: File, role: "diffuse" | "normal") {
    setImporting(true);
    setError("");
    try {
      const { png, width, height } = await importActorSheet(file);
      if (role === "normal" && (!image || width !== image.width || height !== image.height)) {
        throw new Error(t("assetManager.npcSheet.normalSize"));
      }
      const current = builtinActorDraft(id) ?? newBuiltinActorDraft(id);
      const sources = { ...current.sources };
      const replacements = { ...current.replacements, [role]: png };
      if (role === "diffuse") {
        delete sources.emissive;
        if (!image || width !== image.width || height !== image.height) {
          delete sources.normal;
          delete replacements.normal;
          delete sources.mask;
          delete replacements.mask;
        }
      }
      await saveBuiltinDefinitionDraft({ ...current, sources, replacements, slicingSource: undefined });
      if (role === "diffuse") setCheckSockets(!!current.appearance.sockets?.length);
    } catch (reason) { setError(errorText(reason)); }
    finally { setImporting(false); }
  }
  const removeNormal = () => {
    const current = builtinActorDraft(id) ?? newBuiltinActorDraft(id);
    return saveBuiltinDefinitionDraft({
      ...current, sources: { ...current.sources, normal: undefined }, replacements: { ...current.replacements, normal: undefined },
      slicingSource: undefined,
    }).catch(reason => setError(errorText(reason)));
  };
  const normalEditor: ChannelEditor = {
    view: { pixelArt: false, transparency: { source: "alpha", colorKey: "#ff00ff" },
      slot: key => key === "diffuse" ? { mode: "uploaded", has: !!files.diffuse } : { mode: files.normal ? "uploaded" : "none", has: !!files.normal } },
    busy: busy || importing, aiDepth: false, channels: ["normal"], accept: "image/png,image/webp",
    modes: () => ["uploaded", "none"],
    chooseFile: (_key, file) => importSheet(file, "normal"),
    setMode: (_key, mode, open) => {
      if (mode === "uploaded") { if (!files.normal) open?.(); }
      else void removeNormal();
    },
    remove: async () => { await removeNormal(); },
    diffuseBlob: () => fetchFile(files.diffuse),
    applyAiMaps: async (_depth, normal) => {
      if (!normal) return;
      if (normal.size > MAX_PNG_BYTES) throw new Error(t("assetManager.npcSheet.fileError"));
      await importSheet(new File([normal], "normal.png", { type: "image/png" }), "normal");
    },
    onError: setError,
  };
  const fetchFile = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(t("assetManager.npcSheet.loadError"));
    return response.blob();
  };
  async function sheetSource() {
    const current = builtinActorDraft(id) ?? newBuiltinActorDraft(id);
    if (current.slicingSource) return current.slicingSource;
    const read = (role: "diffuse" | "normal" | "emissive" | "mask") => current.replacements[role] ??
      (current.sources[role] ? fetchFile(current.sources[role]!) : undefined);
    const [diffuse, normal, emissive, mask] = await Promise.all([read("diffuse"), read("normal"), read("emissive"), read("mask")]);
    return { diffuse: diffuse!, normal, emissive, mask };
  }
  async function loadSlicing() {
    const source = await sheetSource();
    // (the frames' alignment so far, as moved source rects: nothing jumps on the first cut)
    const offsets = alignment?.offsets;
    const initial = "slicing" in source ? source.slicing : image && offsets?.length === layout.cols * layout.rows
      ? { ...evenSlicing(image.width, image.height, layout.cols, layout.rows), shifts: offsets.map(([x, y]): [number, number] => [-x, -y]) }
      : undefined;
    return { image: source.diffuse, initial };
  }
  async function applySlicing(slicing: SheetSlicing) {
    const source = await sheetSource();
    const out = await repackFiles(source, slicing);
    const current = builtinActorDraft(id) ?? newBuiltinActorDraft(id);
    // (the figure keeps its size on the map when its cell grows or shrinks)
    const grown = image ? out.cell[1] / (image.height / layout.rows) : 1;
    const height = Math.min(ACTOR_HEIGHT_MAX, Math.max(ACTOR_HEIGHT_MIN, Math.round(current.appearance.height * grown * 100) / 100));
    await saveBuiltinDefinitionDraft({
      ...current, sources: { diffuse: current.sources.diffuse },
      replacements: {
        diffuse: out.diffuse, normal: out.normal ?? undefined, emissive: out.emissive ?? undefined, mask: out.mask ?? undefined,
      },
      appearance: { ...current.appearance, height, cellAspect: out.cell[0] / out.cell[1], alignment: undefined },
      slicingSource: { ...source, slicing },
    });
    setCheckSockets(!!current.appearance.sockets?.length);
  }
  function setMask(mask: Blob | null) {
    const current = builtinActorDraft(id) ?? newBuiltinActorDraft(id);
    void saveBuiltinDefinitionDraft({
      ...current, sources: { ...current.sources, mask: undefined }, replacements: { ...current.replacements, mask: mask ?? undefined },
      slicingSource: undefined,
    }).catch(reason => setError(errorText(reason)));
  }
  return <section className="space-y-3 text-xs">
    <BuiltinDefinitionActions kind="actors" id={id} name={type.name} valid={valid && !importing} onBusy={setBusy}/>
    <fieldset disabled={busy || importing || draft?.restore} className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <label>{t("assetManager.nameLabel")} <input className={field} value={appearance.name} maxLength={100}
          onChange={event => change({ name: event.target.value })}/></label>
        <label>{t("assetManager.builtin.cellAspect")}{" "}
          <input className={field + " w-24"} type="number" step="any" min={0.001} value={appearance.cellAspect} onChange={event => {
            if (event.target.valueAsNumber > 0) change({ cellAspect: event.target.valueAsNumber });
          }}/>
        </label>
        <NpcSizeField value={appearance.height} onChange={height => change({ height })}/>
        <NpcElevationField value={appearance.elevation ?? builtinActorRepo(id).elevation ?? 0} onChange={elevation => change({ elevation })}/>
        <label title={t("assetManager.npcSheet.neutralHint")}>
          <input type="checkbox" checked={appearance.neutral ?? !!builtinActorRepo(id).neutral}
            onChange={event => change({ neutral: event.target.checked })}/>{" "}{t("assetManager.npcSheet.neutral")}
        </label>
        <label title={t("assetManager.npcSheet.wideHint")}>
          <input type="checkbox" checked={appearance.wide ?? !!builtinActorRepo(id).wide}
            onChange={event => change({ wide: event.target.checked })}/>{" "}{t("assetManager.npcSheet.wide")}
        </label>
        <label title={t("assetManager.npcSheet.ambientHint")}>
          <input type="checkbox" checked={appearance.ambient ?? !!builtinActorRepo(id).ambient}
            onChange={event => change({ ambient: event.target.checked })}/>{" "}{t("assetManager.npcSheet.ambient")}
        </label>
        {(["cols", "rows"] as const).map(key => <label key={key}>
          {t(key === "cols" ? "assetManager.npcSheet.columns" : "assetManager.npcSheet.rows")}{" "}
          <select className={field} value={layout[key]} onChange={event => changeGrid(
            key === "cols" ? +event.target.value : layout.cols, key === "rows" ? +event.target.value : layout.rows,
          )}>{Array.from({ length: key === "cols" ? 16 : 64 }, (_, index) => <option key={index}>{index + 1}</option>)}</select>
        </label>)}
      </div>
      <div className="max-w-md">
        <ActorStatsFields id={id} value={appearance.stats} base={builtinActorRepo(id)} flags={appearance}
          onChange={stats => change({ stats })}/>
      </div>
      <label className="grid gap-1">
        {t("assetManager.npcSheet.diffuse")}
        <input type="file" accept="image/png,image/webp" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importSheet(file, "diffuse");
        }}/>
      </label>
      <div className="max-w-md"><ChannelCards editor={normalEditor} channels={["normal"]} urls={{ normal: files.normal }}/></div>
      <details {...toned("navy")} className="tone-boxed p-2">
        <summary>{t("assetManager.npcSheet.roles")}</summary>
        <RowSequenceFields layout={layout} onChange={next => change({ layout: next })}/>
        {type.restCall && <label>{t("assetManager.npcSheet.role.call")}{" "}
          <select className={field} value={layout.callRow ?? ""} onChange={event => change({
            layout: { ...layout, callRow: event.target.value === "" ? undefined : +event.target.value },
          })}>
            <option value="">—</option>
            {Array.from({ length: layout.rows }, (_, row) => <option key={row} value={row}>{row + 1}</option>)}
          </select>
        </label>}
      </details>
      <details {...toned("olive")} className="tone-boxed p-2">
        <summary>{t("assetManager.npcSheet.directions")}</summary>
        <div className="flex flex-wrap gap-3">
          {ACTOR_VIEW_SECTORS.map((sector, index) => {
            const directions = layout.directions ?? ACTOR_VIEW_SECTORS.map((_, i) => defaultActorView(layout.cols, i));
            const view = directions[index];
            const patch = (changeView: Partial<typeof view>) => change({
              layout: { ...layout, directions: directions.map((current, i) => i === index ? { ...current, ...changeView } : current) },
            });
            return <div key={sector} className="flex items-center gap-2">
              <label>{t(`assetManager.npcSheet.direction.${sector}`)}{" "}
                <select className={field} value={view.col} onChange={event => patch({ col: +event.target.value })}>
                  {Array.from({ length: layout.cols }, (_, col) => <option key={col} value={col}>{col + 1}</option>)}
                </select>
              </label>
              <label><input type="checkbox" checked={view.mirror} onChange={event => patch({ mirror: event.target.checked })}/>
                {" "}{t("assetManager.builtin.mirror")}
              </label>
            </div>;
          })}
        </div>
      </details>
      <SheetSlicer cols={layout.cols} rows={layout.rows} disabled={busy || importing || !!draft?.restore}
        version={draft?.slicingSource?.diffuse ?? files.diffuse} load={loadSlicing} onApply={applySlicing}/>
      <ActorAlignment key={layout.cols + "x" + layout.rows} image={image} layout={layout} offsets={alignment?.offsets ?? []}
        onOffsetsChange={offsets => {
          if (!image || busy || importing || draft?.restore) return;
          change({ alignment: { cell: [image.width / layout.cols, image.height / layout.rows], offsets } });
        }}/>
    </fieldset>
    <ActorAttachmentFields image={valid ? image : null} layout={{ ...layout, cellAspect: appearance.cellAspect }}
      offsets={alignment?.offsets ?? []} world={assetWorld(id)} worldHeight={appearance.height}
      actorScale={actorSize(id)} value={appearance} disabled={busy || importing || !!draft?.restore} onChange={change}
      maskUrl={files.mask} onMask={setMask}/>
    {checkSockets && !!appearance.sockets?.length && <p role="status" className="text-amber-300">{t("assetManager.npcSheet.checkSockets")}</p>}
    {(error || (image && gridChanged && !valid)) && <p role="alert" className="text-red-300">{error || t("assetManager.npcSheet.invalid")}</p>}
  </section>;
}
