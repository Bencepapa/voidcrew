import { useLayoutEffect, useState, type RefObject } from "react";
import { readPerches, type PerchPoint, type PerchPosition, type PerchSource, type PerchSpec, type PerchUV } from "../game/perches";
import { t } from "../i18n";
import { UVAnchorPicker } from "./AttachmentAnchorPicker";
import type { ModelPerchPreview } from "./modelPerchPreview";
import { toned } from "./groupTones";

const field = "min-w-0 w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1";
const button = "rounded border border-neutral-700 bg-neutral-800 px-2 py-1 disabled:opacity-50";
const center = { u: 0.5, v: 0.5 };
const corners = ["0", "1"] as const;
const initialArea = { u0: .25, v0: .25, u1: .75, v1: .75 };

function initialPosition(source: PerchSource): PerchPosition {
  if (source === "billboard") return { anchor: center };
  if (source === "model") return { point: { x: 0, y: 0, z: 0 } };
  return { points: [center] };
}

export function PerchFields({ source, perches = [], image, modelPreview, disabled, onChange }: {
  source: PerchSource;
  perches?: readonly PerchSpec[];
  image?: string;
  modelPreview?: RefObject<ModelPerchPreview | null>;
  disabled?: boolean;
  onChange?: (perches: PerchSpec[]) => void;
}) {
  const [selectedId, select] = useState<string>();
  const [markerId, selectMarker] = useState("0");
  const [pickingId, setPickingId] = useState<string>();
  const [invalidId, setInvalidId] = useState(false);
  const selected = perches.find(perch => perch.id === selectedId) ?? perches[0];
  const locked = !!disabled || !onChange;

  function save(next: PerchSpec[]) {
    if (!locked) onChange?.(readPerches(next, source)!);
  }

  function edit(next: PerchSpec) {
    save(perches.map(perch => perch === selected ? next : perch));
  }

  function setModelPoint(point: PerchPoint) {
    if (!selected || !("point" in selected)) return;
    edit({ ...selected, point });
    setPickingId(undefined);
  }

  useLayoutEffect(() => {
    if (!modelPreview || !selected || !("point" in selected)) return;
    modelPreview.current = {
      point: selected.point,
      onPick: !locked && pickingId === selected.id ? setModelPoint : undefined,
    };
    return () => { modelPreview.current = null; };
  });

  function add() {
    let number = perches.length + 1;
    while (perches.some(perch => perch.id === `perch-${number}`)) number++;
    const id = `perch-${number}`;
    selectRow(id);
    save([...perches, { id, pose: "sit", tags: [], capacity: 1, ...initialPosition(source) }]);
  }

  function selectRow(id: string) {
    select(id);
    selectMarker("0");
    setPickingId(undefined);
    setInvalidId(false);
  }

  function rename(id: string) {
    if (!selected || id === selected.id) { setInvalidId(false); return; }
    if (!/^[a-z0-9_-]+$/i.test(id) || perches.some(perch => perch.id === id)) {
      setInvalidId(true);
      return;
    }
    selectRow(id);
    edit({ ...selected, id });
  }

  function setUV(id: string, anchor: PerchUV) {
    if (!selected) return;
    if ("anchor" in selected) edit({ ...selected, anchor });
    if ("points" in selected) edit({ ...selected, points: selected.points.map((point, index) => String(index) === id ? anchor : point) });
    if ("area" in selected) {
      const { area } = selected;
      edit({ ...selected, area: id === "0" ? { ...area, u0: anchor.u, v0: anchor.v } : { ...area, u1: anchor.u, v1: anchor.v } });
    }
  }

  const uvPoints = selected && ("anchor" in selected ? [selected.anchor] : "points" in selected ? selected.points : "area" in selected
    ? [{ u: selected.area.u0, v: selected.area.v0 }, { u: selected.area.u1, v: selected.area.v1 }] : []);
  const markers = uvPoints?.map((anchor, index) => ({
    id: String(index), anchor,
    label: selected && "area" in selected
      ? t("assetManager.perches.corner", { n: index + 1 })
      : t("assetManager.perches.uvPoint", { n: index + 1 }),
  })) ?? [];
  const marker = markers.find(marker => marker.id === markerId) ?? markers[0];

  return <details open {...toned("gold")} className="tone-boxed p-2 text-xs">
    <summary className="cursor-pointer font-semibold">{t("assetManager.perches.title")}</summary>
      {!!perches.length && <label className="mt-2 grid gap-1">{t("assetManager.perches.list")}
        <select className={field} aria-label={t("assetManager.perches.list")} value={selected?.id} onChange={event => selectRow(event.target.value)}>
          {perches.map(perch => <option key={perch.id} value={perch.id}>{perch.id}</option>)}
        </select>
      </label>}
    <fieldset disabled={locked} className="mt-2 grid min-w-0 gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={add}>{t("assetManager.perches.add")}</button>
        {selected && <button type="button" className={button} onClick={() => {
          selectRow(perches.find(perch => perch !== selected)?.id ?? "");
          save(perches.filter(perch => perch !== selected));
        }}>{t("assetManager.perches.remove")}</button>}
      </div>
      {selected && <div key={selected.id} className="grid gap-2">
        <label className="grid gap-1">{t("assetManager.perches.id")}
          <input className={field} defaultValue={selected.id} aria-invalid={invalidId}
            onBlur={event => rename(event.currentTarget.value.trim())} onKeyDown={blurOnEnter}/>
        </label>
        {invalidId && <p role="alert" className="text-red-300">{t("assetManager.perches.invalidId")}</p>}
        <label className="grid gap-1">{t("assetManager.perches.pose")}
          <select className={field} aria-label={t("assetManager.perches.pose")} value={selected.pose}
            onChange={event => edit({ ...selected, pose: event.target.value === "hang" ? "hang" : "sit" })}>
            <option value="sit">{t("assetManager.perches.sit")}</option>
            <option value="hang">{t("assetManager.perches.hang")}</option>
          </select>
        </label>
        <label className="grid gap-1">{t("assetManager.perches.tags")}
          <input className={field} defaultValue={selected.tags.join(", ")} onKeyDown={blurOnEnter}
            onBlur={event => {
              const previous = selected.tags.join(", ");
              if (event.currentTarget.value === previous) return;
              const tags = [...new Set(event.currentTarget.value.split(",").map(tag => tag.trim()).filter(Boolean))];
              event.currentTarget.value = tags.join(", ");
              if (event.currentTarget.value !== previous) edit({ ...selected, tags });
            }}/>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <Numeric label={t("assetManager.perches.facing")} value={selected.facing} min={0} max={360} optional
            onChange={facing => edit({ ...selected, facing })}/>
          <Numeric label={t("assetManager.perches.capacity")} value={selected.capacity} min={1} integer
            onChange={capacity => edit({ ...selected, capacity: capacity ?? 1 })}/>
        </div>
        {"point" in selected && <>
          <div className="grid grid-cols-3 gap-1">
            {(["x", "y", "z"] as const).map(axis => <Numeric key={axis}
              label={t("assetManager.perches.axis", { axis: axis.toUpperCase() })}
              value={selected.point[axis]} onChange={value => setModelPoint({ ...selected.point, [axis]: value ?? 0 })}/>)}
          </div>
          {modelPreview && <button type="button" className={button} aria-pressed={!locked && pickingId === selected.id}
            onClick={() => setPickingId(pickingId === selected.id ? undefined : selected.id)}>
            {t(pickingId === selected.id ? "assetManager.perches.cancelPick" : "assetManager.perches.pickModel")}
          </button>}
          {!locked && pickingId === selected.id && <p role="status">{t("assetManager.perches.modelHint")}</p>}
        </>}
        {source === "texture" && <label className="grid gap-1">{t("assetManager.perches.position")}
          <select className={field} aria-label={t("assetManager.perches.position")} value={"area" in selected ? "area" : "points"} onChange={event => {
            const { id, pose, tags, facing, capacity } = selected;
            selectMarker("0");
            edit({ id, pose, tags, facing, capacity, ...(event.target.value === "area"
              ? { area: initialArea, density: 1 } : { points: [center] }) });
          }}>
            <option value="points">{t("assetManager.perches.points")}</option>
            <option value="area">{t("assetManager.perches.area")}</option>
          </select>
        </label>}
        {"area" in selected && <Numeric label={t("assetManager.perches.density")} value={selected.density} min={0} integer
          onChange={density => edit({ ...selected, density: density ?? 0 })}/>}
        {"points" in selected && <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => {
            selectMarker(String(selected.points.length));
            edit({ ...selected, points: [...selected.points, center] });
          }}>{t("assetManager.perches.addPoint")}</button>
          <button type="button" className={button} disabled={selected.points.length <= 1} onClick={() => {
            selectMarker("0");
            edit({ ...selected, points: selected.points.filter((_, index) => String(index) !== marker?.id) });
          }}>{t("assetManager.perches.removePoint")}</button>
        </div>}
        {marker && <>
          {markers.length > 1 && <label className="grid gap-1">{t("assetManager.perches.handle")}
            <select className={field} aria-label={t("assetManager.perches.handle")} value={marker.id} onChange={event => selectMarker(event.target.value)}>
              {markers.map(marker => <option key={marker.id} value={marker.id}>{marker.label}</option>)}
            </select>
          </label>}
          <UVAnchorPicker image={image} markers={markers} activeId={marker.id} disabled={locked} onSelect={selectMarker}
            onChange={setUV} alt={t("assetManager.perches.image")} hint={t("assetManager.perches.uvHint")}
            area={"area" in selected ? corners : undefined} commitOnRelease/>
          <div className="grid grid-cols-2 gap-2" key={marker.id}>
            {(["u", "v"] as const).map(axis => <Numeric key={axis}
              label={t("assetManager.perches.axis", { axis: axis.toUpperCase() })} value={marker.anchor[axis]} min={0} max={1}
              onChange={value => setUV(marker.id, { ...marker.anchor, [axis]: value ?? 0 })}/>)}
          </div>
        </>}
      </div>}
    </fieldset>
  </details>;
}

function blurOnEnter(event: React.KeyboardEvent<HTMLInputElement>) {
  if (event.key === "Enter") {
    event.preventDefault();
    event.currentTarget.blur();
  }
}

function Numeric({ label, value, min = -Infinity, max = Infinity, optional, integer, onChange }: {
  label: string;
  value?: number;
  min?: number;
  max?: number;
  optional?: boolean;
  integer?: boolean;
  onChange: (value: number | undefined) => void;
}) {
  return <label className="grid min-w-0 gap-1">{label}
    <input key={value ?? ""} className={field} type="number" step={integer ? 1 : "any"}
      min={Number.isFinite(min) ? min : undefined} max={Number.isFinite(max) ? max : undefined}
      defaultValue={value} onKeyDown={blurOnEnter} onBlur={event => {
        const input = event.currentTarget;
        const typed = input.valueAsNumber;
        const next = Number.isFinite(typed) ? Math.min(max, Math.max(min, integer ? Math.floor(typed) : typed))
          : optional && !input.validity.badInput ? undefined : value;
        input.value = next === undefined ? "" : String(next);
        if (next !== value) onChange(next);
      }}/>
  </label>;
}
