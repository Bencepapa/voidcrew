import { readLeverSkin, type LeverSkin } from "../game/leverSkin";
import { t } from "../i18n";

export function LeverSkinFields({ textures, value, onChange }: {
  textures: ReadonlyMap<string, { label: string }>;
  value?: LeverSkin;
  onChange: (skin: LeverSkin | undefined) => void;
}) {
  return <fieldset className="grid gap-1">
    <legend>{t("operable.leverSkin.title")}</legend>
    {(["off", "on"] as const).map(state => {
      const current = value?.[state] ?? "";
      const ids = new Set([...(current ? [current] : []), ...textures.keys()]);
      return <label key={state} className="grid gap-1">{t(`operable.leverSkin.${state}`)}
        <select className="rounded border border-neutral-700 bg-neutral-900 px-1 py-0.5" value={current}
          onChange={event => onChange(readLeverSkin({ ...value, [state]: event.currentTarget.value }))}>
          <option value="">{t(state === "off" ? "operable.leverSkin.default" : "operable.leverSkin.same")}</option>
          {[...ids].map(id => <option key={id} value={id}>{textures.get(id)?.label ?? id}</option>)}
        </select>
      </label>;
    })}
  </fieldset>;
}
