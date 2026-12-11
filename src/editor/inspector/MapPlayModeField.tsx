import { addons } from "../../addons/registry";
import { t } from "../../i18n";
import { searchAnchor } from "../../search/searchAnchor";

export function MapPlayModeField({ value, onChange }: { value?: string; onChange: (mode?: string) => void }) {
  if (!addons.length) return null;
  const unavailable = value && !addons.some(addon => addon.id === value);
  return <label className="mx-1 flex flex-wrap items-center gap-2 px-2 py-1">
    {t("inspector.playMode")}
    <select {...searchAnchor("setting.map.playMode")} value={value ?? ""}
      className="bg-neutral-800 border border-neutral-700 text-[11px] px-1 py-0.5 rounded-sm"
      onChange={event => {
        onChange(event.currentTarget.value || undefined);
        event.currentTarget.blur();
      }}>
      <option value="">{t("inspector.playMode.firstPerson")}</option>
      {addons.map(({ id, modeLabel }) => <option key={id} value={id}>{t(modeLabel)}</option>)}
      {unavailable && <option value={value} disabled>{t("inspector.playMode.unavailable", { mode: value })}</option>}
    </select>
  </label>;
}
