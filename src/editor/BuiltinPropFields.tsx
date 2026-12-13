import { useState, type RefObject } from "react";
import { PerchFields } from "./PerchFields";
import type { ModelPerchPreview } from "./modelPerchPreview";
import {
  optionalPropTexture, propAppearanceSized, propAppearanceTextures, type PropAppearance,
} from "../game/builtinPropAppearance";
import { defaultPropShadow } from "../game/propShadow";
import { SwitchSoundFields } from "./DoorSoundFields";
import { isSwitchModel } from "../game/switchSounds";
import { supportsSwitchSprite } from "../game/switchSprite";
import { isFloorOperableModel, readFloorOperableAppearance } from "../game/floorOperableAppearance";
import type { AttachmentContext } from "../game/mapEnvironment";
import { PROP_TYPES } from "../game/props";
import { assetInWorld, assetWorld } from "../game/worlds";
import { t, type Key } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";
import { isTextureSetId, TEXTURE_SETS } from "../render/textureSets";
import { BuiltinDefinitionActions, useBuiltinDefinitions } from "./BuiltinDefinitionActions";
import { builtinPropDraft, newBuiltinPropDraft, saveBuiltinDefinitionDraft } from "./builtinDefinitionState";
import { PropAttachmentFields } from "./PropAttachmentFields";
import { FloorOperableFields } from "./FloorOperableFields";
import { LeverSkinFields } from "./LeverSkinFields";
import { SwitchSpriteFields } from "./SwitchSpriteFields";
import { propTextures } from "./sharedProps";
import { errorText } from "./TexturePanel";

const field = "min-w-0 rounded border border-neutral-700 bg-neutral-900 px-1 py-0.5";
const sizeAnchors = {
  0: searchAnchor("assetManager.prop.width"),
  1: searchAnchor("assetManager.prop.height"),
  2: searchAnchor("assetManager.prop.depth"),
};
const numberAnchors = {
  elevation: searchAnchor("assetManager.prop.elevation"),
  relief: searchAnchor("assetManager.prop.relief"),
  shadow: searchAnchor("assetManager.prop.shadow"),
};
const booleanAnchors = {
  blocks: searchAnchor("assetManager.prop.blocks"),
  wall: searchAnchor("assetManager.prop.wall"),
  noShadow: searchAnchor("assetManager.prop.noShadow"),
};
const textureLabels = {
  texture: "assetManager.builtin.propTexture", textureB: "assetManager.builtin.propTextureB", side: "assetManager.builtin.propSide",
  top: "editorShell.propEditor.topView", views: "assetManager.builtin.propViews", door: "assetManager.doorType.leaf",
  inside: "assetManager.builtin.propInside",
} as const satisfies Record<string, Key>;
const numbers = [
  ["elevation", "editorShell.propEditor.elevation", 0], ["relief", "editorShell.propEditor.relief", 1],
  ["smoothRelief", "assetManager.builtin.smoothRelief", 1], ["normal", "editorShell.propEditor.normal", 1],
  ["shadow", "assetManager.propDraft.shadow", 0],
] as const satisfies ReadonlyArray<readonly [keyof PropAppearance, Key, number]>;

export function BuiltinPropFields({ id, label, openBoxes, attachmentContext, diffuse, modelPreview }: {
  id: string; label: string; openBoxes(): void; attachmentContext: AttachmentContext; diffuse?: string;
  modelPreview?: RefObject<ModelPerchPreview | null>;
}) {
  useBuiltinDefinitions();
  const type = PROP_TYPES[id];
  const draft = builtinPropDraft(id);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const world = assetWorld(id);
  const fields = draft?.appearance ?? newBuiltinPropDraft(id).appearance;
  const textures = propTextures(world);
  const change = (patch: Partial<PropAppearance>) => {
    const current = builtinPropDraft(id) ?? newBuiltinPropDraft(id);
    setError("");
    void saveBuiltinDefinitionDraft({ ...current, appearance: { ...current.appearance, ...patch } }).catch(reason => setError(errorText(reason)));
  };
  return <section className="space-y-2 rounded border border-neutral-800 p-2 text-xs">
    <BuiltinDefinitionActions kind="props" id={id} name={label} valid={fields.name === undefined || !!fields.name.trim()} onBusy={setBusy}/>
    <fieldset disabled={busy || draft?.restore} className="grid gap-2">
      <label className="grid gap-1">{t("assetManager.nameLabel")}
        <input {...searchAnchor("assetManager.prop.name")} className={field} maxLength={100} value={fields.name ?? ""} placeholder={label}
          onChange={event => change({ name: event.target.value || undefined })}/>
      </label>
      {type.kind === "operable" && isFloorOperableModel(type.model) && <FloorOperableFields model={type.model}
        value={fields.floorAppearance} onChange={patch => change({
          floorAppearance: readFloorOperableAppearance({ ...fields.floorAppearance, ...patch }),
        })}/>}
      {type.kind === "operable" && isSwitchModel(type.model) && <SwitchSoundFields sounds={fields.sounds} world={world}
        onChange={sounds => change({ sounds })}/>}
      {supportsSwitchSprite(type) && <SwitchSpriteFields world={world} value={fields.switchSprite}
        onChange={switchSprite => change({ switchSprite })}/>}
      {type.kind === "operable" && type.model === "lever" && fields.switchSprite?.mode !== "sprite" && <LeverSkinFields
        textures={new Map([...textures].filter(([texture]) => isTextureSetId(texture)))}
        value={fields.leverSkin} onChange={leverSkin => change({ leverSkin })}/>}
      {propAppearanceTextures(type.kind).map(key => {
        const ids = key === "views" ? Object.keys(TEXTURE_SETS).flatMap(id => {
          if (!id.endsWith("_side") || !assetInWorld(id, world)) return [];
          const prefix = id.slice(0, -5);
          return isTextureSetId(prefix + "_top") && (type.kind === "cabin" || isTextureSetId(prefix + "_front")) ? [prefix] : [];
        }) : [...textures.keys()];
        const options = new Set([fields[key] ?? "", ...ids]);
        return <label key={key} className="grid gap-1">{t(textureLabels[key])}
          <select {...(key === "texture" ? searchAnchor("assetManager.prop.texture") : key === "textureB" ? searchAnchor("assetManager.prop.textureB") : {})} className={field} value={fields[key] ?? ""} onChange={event => change({ [key]: event.target.value || undefined })}>
            {(optionalPropTexture(type.kind, key) || !fields[key]) && <option value="">{t("assetManager.builtin.defaultTexture")}</option>}
            {[...options].filter(Boolean).map(option => <option key={option} value={option}>{textures.get(option)?.label ?? option}</option>)}
          </select>
        </label>;
      })}
      {propAppearanceSized(type.kind) && <>
        <div className="grid gap-1"><span>{t("editorShell.propEditor.size")}</span>
          <div className="grid grid-cols-3 gap-1">{([0, 1, 2] as const).map(axis =>
            <input {...sizeAnchors[axis]} key={axis} aria-label={t("assetManager.builtin.propDimension", { axis: "XYZ"[axis] })}
              className={field} type="number" step="any" min={0.001} value={type.size[axis]} onChange={event => {
                if (!(event.target.valueAsNumber > 0)) return;
                const size = [...type.size] as typeof type.size;
                size[axis] = event.target.valueAsNumber;
                change({ size });
              }}/>
          )}</div>
        </div>
        {numbers.map(([key, title, fallback]) => <label key={key} className="flex items-center justify-between gap-2">{t(title)}
          <input {...(key === "elevation" || key === "relief" || key === "shadow" ? numberAnchors[key] : {})} className={field + " w-20"} type="number" step="any" min={key === "elevation" ? undefined : 0}
            max={key === "shadow" ? 1 : undefined} value={fields[key] ?? (key === "shadow" ? defaultPropShadow(type.kind) : fallback)} onChange={event => {
              const value = event.target.valueAsNumber;
              if (Number.isFinite(value) && event.target.validity.valid) change({ [key]: value });
            }}/>
        </label>)}
        {(["blocks", "wall", "noShadow"] as const).map(key => <label key={key} className="flex items-center gap-2">
          <input {...booleanAnchors[key]} type="checkbox" checked={fields[key] === true} onChange={event => change({ [key]: event.target.checked })}/>
          {t(`assetManager.propDraft.${key}`)}
        </label>)}
      </>}
      {type.kind === "views" && <button type="button" className={field} onClick={openBoxes}>{t("editorShell.propEditor.propBoxes")}</button>}
    </fieldset>
    {type.kind === "billboard" && <PropAttachmentFields attachments={fields.attachments} world={world}
      texture={type.texture} image={diffuse} context={attachmentContext} disabled={busy || draft?.restore}
      onChange={attachments => change({ attachments })}/>}
    {type.kind !== "puddle" && <PerchFields source={type.kind === "billboard" ? "billboard" : "model"}
      perches={type.perches} image={diffuse} modelPreview={modelPreview} disabled={busy || draft?.restore}
      onChange={perches => change({ perches })}/>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
  </section>;
}
