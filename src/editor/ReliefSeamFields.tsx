import { DEFAULT_RELIEF_SEAM_WIDTH, MAX_RELIEF_SEAM_WIDTH, type ReliefSeamSettings } from "../game/reliefSeamSettings";
import { t } from "../i18n";

export function ReliefSeamFields({ value, inherit = false, onChange }: {
  value: ReliefSeamSettings;
  inherit?: boolean;
  onChange: (patch: ReliefSeamSettings) => void;
}) {
  const width = Math.min(MAX_RELIEF_SEAM_WIDTH, value.reliefSeamWidth ?? DEFAULT_RELIEF_SEAM_WIDTH);
  const overrideWidth = value.reliefSeamWidth !== undefined;
  return <>
    <div title={t("assetManager.reliefSeamWidthHint")}>
      {inherit && <label className="flex items-center gap-1">
        <input type="checkbox" checked={overrideWidth}
          onChange={event => onChange({ reliefSeamWidth: event.target.checked ? width : undefined })} />
        {t("assetManager.reliefSeamOverride")}
      </label>}
      <label className="my-1 block">
        {t("assetManager.reliefSeamWidth")} {(!inherit || overrideWidth) && <strong>{width.toFixed(2)}</strong>}
        <input className="block w-full disabled:opacity-50" type="range" min={0} max={MAX_RELIEF_SEAM_WIDTH} step={0.01} value={width}
          disabled={inherit && !overrideWidth} onChange={event => onChange({ reliefSeamWidth: event.target.valueAsNumber })} />
      </label>
    </div>
    <label className="my-1 flex items-center justify-between gap-2">
      {t("assetManager.reliefSeamDepth")}
      <select className="rounded border border-neutral-700 bg-neutral-800 px-1 py-0.5"
        value={value.reliefSeamDepth ?? (inherit ? "" : "average")}
        onChange={event => onChange({ reliefSeamDepth: event.target.value === "flat" ? "flat" : event.target.value === "average" ? "average" : undefined })}>
        {inherit && <option value="">{t("assetManager.reliefSeamInherit")}</option>}
        <option value="flat">{t("assetManager.reliefSeamFlat")}</option>
        <option value="average">{t("assetManager.reliefSeamAverage")}</option>
      </select>
    </label>
  </>;
}
