import { useContext, useState } from "react";
import type { MapFile } from "../../game/mapFormat";
import { t } from "../../i18n";
import { suggestTimeOfDay, type TimeOfDayLighting } from "../timeOfDaySuggestion";
import { BUTTON, CommitContext, idle } from "./parts";

const TIMES = ["day", "dusk", "night"] as const;

export function TimeOfDayField({ value, lighting, onChange }: {
  value: MapFile["timeOfDay"];
  lighting: TimeOfDayLighting;
  onChange: (value: MapFile["timeOfDay"]) => void;
}) {
  const commit = useContext(CommitContext);
  const [showTip, setShowTip] = useState(false);
  const suggestion = showTip ? suggestTimeOfDay(lighting) : undefined;

  return <div className="flex flex-col gap-1">
    <label>
      {t("inspector.timeOfDay")}
      <select value={value ?? ""} onChange={(event) => {
        onChange(TIMES.find((time) => time === event.currentTarget.value));
        commit();
      }}>
        <option value="">{t("inspector.timeOfDay.unset")}</option>
        {TIMES.map((time) => <option key={time} value={time}>{t(`inspector.timeOfDay.${time}`)}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap items-center gap-1">
      <button type="button" className={`${BUTTON} ${idle}`} aria-expanded={showTip} onClick={() => setShowTip((show) => !show)}>
        {t("inspector.timeOfDay.tip")}
      </button>
      <span role="status">{showTip && (suggestion
        ? t("inspector.timeOfDay.suggestion", { time: t(`inspector.timeOfDay.${suggestion}`) })
        : t("inspector.timeOfDay.noSuggestion"))}</span>
    </div>
  </div>;
}
