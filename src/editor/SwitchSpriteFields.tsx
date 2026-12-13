import { resolveSwitchSprite, type SwitchSprite } from "../game/switchSprite";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { useSharedImages } from "../render/sharedImages";

const field = "min-w-0 rounded border border-neutral-700 bg-neutral-900 px-1 py-0.5";

export function SwitchSpriteFields({ world, value, defaults, override, onChange }: {
  world: WorldId;
  value?: SwitchSprite;
  defaults?: SwitchSprite;
  override?: boolean;
  onChange: (value: SwitchSprite | undefined) => void;
}) {
  const images = useSharedImages();
  const choices = images.filter(image => image.world === world && (image.type === "portrait" || image.type === "decal"));
  const mode = value?.mode ?? (override ? "" : "model");
  const effective = value ?? defaults;
  const frames = value?.mode === "sprite" ? value : undefined;
  const resolved = resolveSwitchSprite(defaults, value);
  return <fieldset className="grid gap-1">
    <legend>{t("operable.sprite.title")}</legend>
    <label className="grid gap-1">{t("operable.appearance.look")}
      <select className={field} value={mode} onChange={event => {
        const next = event.currentTarget.value;
        if (next === "sprite") onChange({ mode: "sprite" });
        else onChange(next === "model" && override ? { mode: "model" } : undefined);
      }}>
        {override && <option value="">{t("operable.sprite.inherit")}</option>}
        <option value="model">{t("operable.sprite.model")}</option>
        <option value="sprite">{t("operable.sprite.cutout")}</option>
      </select>
    </label>
    {effective?.mode === "sprite" && <>
      <p className="text-neutral-400">{t("operable.sprite.hint")}</p>
      <div className="grid grid-cols-2 gap-2">
        {(["off", "on"] as const).map(state => {
          const current = frames?.[state] ?? "";
          const preview = choices.find(image => image.id === resolved?.[state]);
          return <label key={state} className="grid min-w-0 gap-1">
            {t(`operable.sprite.${state}`)}
            <select className={field} value={current} onChange={event =>
              onChange({ mode: "sprite", ...frames, [state]: event.currentTarget.value || undefined })}>
              <option value="">{t(override ? "operable.sprite.inherit" : "operable.sprite.otherFrame")}</option>
              {current && !choices.some(image => image.id === current) && <option value={current}>{current}</option>}
              {choices.map(image => <option key={image.id} value={image.id}>{image.name}</option>)}
            </select>
            {preview && <img src={preview.url} alt="" className="h-16 w-full rounded border border-neutral-700 bg-neutral-950 object-contain"/>}
          </label>;
        })}
      </div>
    </>}
  </fieldset>;
}
