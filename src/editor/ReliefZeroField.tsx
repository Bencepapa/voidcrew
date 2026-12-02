import { useEffect, useState } from "react";
import { t } from "../i18n";
import { averageReliefBorder } from "../render/reliefCalibration";
import { loadHeightGrid } from "../render/reliefMesh";

export function ReliefZeroField({ depthUrl, value, onChange }: {
  depthUrl?: string;
  value?: number;
  onChange: (zero: number | undefined) => void;
}) {
  const [border, setBorder] = useState<{ url: string; zero: number | undefined }>();
  useEffect(() => {
    if (!depthUrl) return;
    let active = true;
    loadHeightGrid(depthUrl, true).then(averageReliefBorder).then(zero => {
      if (active) setBorder({ url: depthUrl, zero });
    }).catch(() => {
      if (active) setBorder({ url: depthUrl, zero: undefined });
    });
    return () => { active = false; };
  }, [depthUrl]);
  const auto = border?.url === depthUrl ? border?.zero : undefined;
  return <div className="my-1" title={t("assetManager.reliefZeroHint")}>
    <label className="block text-sm">
      {t("assetManager.reliefZero")} <strong>{value === undefined ? t("assetManager.reliefZeroDefault") : `${(value * 100).toFixed(1)}%`}</strong>
      <input className="block w-full" type="range" min="-0.01" max="1" step="0.01"
        value={value ?? -0.01} aria-valuetext={value === undefined ? t("assetManager.reliefZeroDefault") : undefined}
        onChange={event => onChange(event.target.valueAsNumber < 0 ? undefined : event.target.valueAsNumber)} />
    </label>
    <button className="mt-1 rounded-sm border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs disabled:opacity-40"
      type="button" disabled={auto === undefined} onClick={() => onChange(auto)}>{t("assetManager.reliefZeroAuto")}</button>
  </div>;
}
