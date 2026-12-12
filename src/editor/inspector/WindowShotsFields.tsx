import { useContext } from "react";
import type { WindowShots } from "../../game/windowShots";
import { t } from "../../i18n";
import { NumberField } from "../NumberField";
import { CommitContext } from "./parts";

export function WindowShotsFields({ value, onChange }: {
  value?: WindowShots;
  onChange: (value: WindowShots | undefined, field?: string) => void;
}) {
  const commit = useContext(CommitContext);
  return <>
    <label className="flex items-center gap-1">
      <input type="checkbox" checked={!!value} onChange={event => onChange(event.target.checked ? { hits: 2, chance: 0.5 } : undefined)} />
      {t("air.windowShots")}
    </label>
    {value && <>
      <NumberField label={t("air.windowHits")} value={value.hits} min={1} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={2}
        onChange={hits => onChange({ ...value, hits: Math.round(hits) }, "hits")} onCommit={commit} />
      <NumberField label={t("air.windowChance")} value={value.chance} min={0} max={1} step={0.05} defaultValue={0.5}
        onChange={chance => onChange({ ...value, chance }, "chance")} onCommit={commit} />
    </>}
  </>;
}
