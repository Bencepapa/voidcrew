import { useContext } from "react";
import {
  FLOOR_OPERABLE_LIMITS, resolveFloorOperableAppearance, type FloorOperableAppearance, type FloorOperableModel,
} from "../game/floorOperableAppearance";
import { t } from "../i18n";
import { useSharedImages } from "../render/sharedImages";
import { TEXTURE_SETS } from "../render/textureSets";
import { CommitContext } from "./inspector/parts";
import { useTextureVersion } from "./textureLibrary";

const field = "min-w-0 rounded border border-neutral-700 bg-neutral-900 px-1 py-0.5";

export function FloorOperableFields({ model, value, defaults, override, onChange }: {
  model: FloorOperableModel;
  value?: FloorOperableAppearance;
  defaults?: FloorOperableAppearance;
  override?: boolean;
  onChange: (patch: FloorOperableAppearance) => void;
}) {
  useTextureVersion();
  const images = useSharedImages();
  const commit = useContext(CommitContext);
  const inherited = resolveFloorOperableAppearance(model, defaults);
  const resolved = resolveFloorOperableAppearance(model, defaults, value);
  const textures = new Map(Object.entries(TEXTURE_SETS).filter(([, set]) => set.diffuse)
    .map(([id, set]) => [id, set.label]));
  for (const image of images) if (!textures.has(image.id)) textures.set(image.id, image.name);
  if (value?.texture && !textures.has(value.texture)) textures.set(value.texture, value.texture);
  const inheritedTexture = inherited.texture && (textures.get(inherited.texture) ?? inherited.texture);
  const floor = t("operable.appearance.floor");
  const box = t("operable.appearance.box");
  return <div className="grid gap-1">
    <label className="grid gap-1">{t("operable.appearance.look")}
      <select className={field} value={value?.look ?? ""} onChange={event => {
        const look = event.currentTarget.value;
        onChange({ look: look === "floor" || look === "box" ? look : undefined });
      }}>
        <option value="">{override ? t("operable.appearance.inherit", { value: inherited.look === "floor" ? floor : box }) : t("operable.appearance.inherit", { value: floor })}</option>
        <option value="floor">{floor}</option>
        <option value="box">{box}</option>
      </select>
    </label>
    {resolved.look === "floor" && <>
      {model === "plate" && <>
        <label className="grid gap-1">{t("operable.appearance.plateStyle")}
          <select className={field} value={value?.plateStyle ?? ""} onChange={event => {
            const style = event.currentTarget.value;
            onChange({ plateStyle: style === "sunken" || style === "raised" ? style : undefined });
          }}>
            <option value="">{t("operable.appearance.inherit", { value: t(`operable.appearance.${inherited.plateStyle}`) })}</option>
            <option value="sunken">{t("operable.appearance.sunken")}</option>
            <option value="raised">{t("operable.appearance.raised")}</option>
          </select>
        </label>
        <label className="grid gap-1">{t("operable.appearance.plateShape")}
          <select className={field} value={value?.plateShape ?? ""} onChange={event => {
            const shape = event.currentTarget.value;
            onChange({ plateShape: shape === "square" || shape === "round" ? shape : undefined });
          }}>
            <option value="">{t("operable.appearance.inherit", { value: t(`operable.appearance.${inherited.plateShape}`) })}</option>
            <option value="square">{t("operable.appearance.square")}</option>
            <option value="round">{t("operable.appearance.round")}</option>
          </select>
        </label>
      </>}
      <label className="grid gap-1">{t("operable.appearance.texture")}
        <select className={field} value={value?.texture ?? ""} onChange={event => onChange({ texture: event.currentTarget.value || undefined })}>
          <option value="">{override ? t("operable.appearance.inherit", { value: inheritedTexture || t("operable.appearance.cellTexture") }) : t("operable.appearance.cellTexture")}</option>
          {[...textures].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      {(["gap", "sink", "sinkMs", "plateHeight"] as const).filter(key =>
        key === "plateHeight" ? model === "plate" && resolved.plateStyle === "raised" : key !== "sink" || resolved.plateStyle !== "raised",
      ).map(key => <label key={key} className="flex items-center justify-between gap-2">
        {t(`operable.appearance.${key}`)}
        <input className={`${field} w-20`} type="number" step="any" min={0} max={FLOOR_OPERABLE_LIMITS[key]}
          value={value?.[key] ?? ""} placeholder={String(inherited[key])} onBlur={commit} onChange={event => {
            const input = event.currentTarget;
            if (input.validity.badInput) return;
            if (input.value === "") onChange({ [key]: undefined });
            else if (input.validity.valid) onChange({ [key]: input.valueAsNumber });
          }}/>
      </label>)}
    </>}
  </div>;
}
