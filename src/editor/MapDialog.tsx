import { useId, useMemo, useState } from "react";
import { t } from "../i18n";
import { WORLDS, LOCKED_WORLD } from "../game/worlds";
import type { WorldId } from "../game/worlds";
import { Dialog, DIALOG_BUTTON, DIALOG_INPUT, DIALOG_PRIMARY } from "./Dialog";
import { deriveMapId, placesOf } from "./mapStore";
import { searchAnchor } from "../search/searchAnchor";

export type MapDialogMode = "new" | "saveAs";
export interface MapDialogValues { place: string; name: string; world: WorldId; width: number; height: number }

// New maps and copies take a place and name, which determine their technical ID.
export function MapDialog({ mode, initial, onSubmit, onClose }: {
  mode: MapDialogMode;
  initial: MapDialogValues;
  // an error text keeps the dialog open
  onSubmit: (v: MapDialogValues) => string | null;
  onClose: () => void;
}) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState("");
  const listId = useId();
  const places = useMemo(() => placesOf(v.world), [v.world]);
  const place = v.place.trim();
  const name = v.name.trim();
  const ok = !!place && !!name;
  const id = deriveMapId(place, name);
  const submit = () => {
    if (!ok) return;
    const err = onSubmit({ ...v, place, name });
    if (err) setError(err);
  };
  const label = "mb-3 flex flex-col gap-1 text-xs text-neutral-300";
  const num = (key: "width" | "height") => (
    <input {...sizeAnchors[key]} type="number" min={7} max={200} className={DIALOG_INPUT} value={v[key]} onChange={(e) => setV({ ...v, [key]: Number(e.target.value) })} />
  );
  return (
    <Dialog title={t(`mapDialog.title.${mode}`)} onClose={onClose} searchScope="mapForm" closeAnchor={searchAnchor("mapForm.close")}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {mode === "new" && (
          <label className={label}>
            {t("mapDialog.world")}
            <select {...searchAnchor("mapForm.world")} className={DIALOG_INPUT} disabled={!!LOCKED_WORLD} value={v.world} onChange={(e) => setV({ ...v, world: e.target.value as WorldId })}>
              {(Object.keys(WORLDS) as WorldId[]).map((w) => <option key={w} value={w}>{t(`mapDialog.world.${w}`)}</option>)}
            </select>
          </label>
        )}
        <label className={label}>
          {t("mapDialog.place")}
          <input {...searchAnchor("mapForm.place")} className={DIALOG_INPUT} list={listId} value={v.place} placeholder={t("mapDialog.placePlaceholder")} onChange={(e) => setV({ ...v, place: e.target.value })} />
          <datalist id={listId}>{places.map((p) => <option key={p} value={p} />)}</datalist>
        </label>
        <label className={label}>
          {t("mapDialog.name")}
          <input {...searchAnchor("mapForm.name")} className={DIALOG_INPUT} value={v.name} placeholder={t("mapDialog.namePlaceholder")} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </label>
        {mode === "new" && (
          <div className="mb-3 grid grid-cols-2 gap-2 text-xs text-neutral-300">
            <label className="flex flex-col gap-1">{t("mapDialog.width")}{num("width")}</label>
            <label className="flex flex-col gap-1">{t("mapDialog.height")}{num("height")}</label>
          </div>
        )}
        {ok && <p className="mb-3 text-xs text-neutral-400">{t("mapDialog.idHint", { id })}</p>}
        {error && <p role="alert" className="mb-3 text-xs text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button {...searchAnchor("mapForm.cancel")} type="button" className={DIALOG_BUTTON} onClick={onClose}>{t("dialog.cancel")}</button>
          <button {...(mode === "new" ? searchAnchor("mapForm.create") : searchAnchor("mapForm.saveCopy"))}
            type="submit" className={DIALOG_PRIMARY} disabled={!ok}>{t(`mapDialog.submit.${mode}`)}</button>
        </div>
      </form>
    </Dialog>
  );
}

const sizeAnchors = {
  width: searchAnchor("mapForm.width"),
  height: searchAnchor("mapForm.height"),
};
