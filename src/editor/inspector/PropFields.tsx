import { assetInWorld } from "../../game/worlds";
import { t } from "../../i18n";
import type { EditorBarProps } from "../EditorBar";
import { KindChoice, Section, slider, chanceSlider, linkFields, BUTTON, idle } from "./parts";

import { PROP_TYPES } from "../../game/props";
import { floorOperableAppearance } from "../../game/floorOperableAppearance";
import { switchTypeSounds } from "../../game/switchSounds";
import { supportsSwitchSprite } from "../../game/switchSprite";
import { PUDDLE_PROP, PUDDLE_RIPPLE, readPuddleRipple } from "../../game/puddle";
import { openAssetManager } from "../AssetManager";
import { isBuiltinProp } from "../builtinDefinitionState";
import { PROP_ELEVATION_FINE_STEP, PROP_ELEVATION_MIN } from "../propElevation";
import { useTextureVersion } from "../textureLibrary";
import { useSharedPropVersion } from "../sharedProps";
import { textureSetsOfKind } from "../../render/textureSets";
import { TexturePicker, textureOptions } from "../TexturePicker";
import { FencePieceFields } from "./FenceFields";
import { OperableFields } from "./OperableFields";
import { LockFields } from "./LockFields";
import { RotationField } from "./RotationField";
import { supportsPropAlpha } from "../../game/surfaceAlpha";
import { SurfaceAlphaFields } from "./SurfaceAlphaFields";

export function PropFields(p: EditorBarProps) {
useTextureVersion();
useSharedPropVersion();
if (!p.prop) return null;
const type = PROP_TYPES[p.prop.name];
const floorDefaults = type?.kind === "operable" ? type.floorAppearance : undefined;
const flushFloor = floorOperableAppearance(type, p.prop.operable?.spec)?.look === "floor";
// (the sets as they are now: a shared one loaded since counts)
const PROP_TEXTURES = [...textureSetsOfKind("wall"), ...textureSetsOfKind("propFace")].filter(id => !id.endsWith("_top"));
return <>
{/* a lever, button, plate or trap: what it does comes first, not folded away */}
{p.prop.operable && <div className="px-2 pt-2"><OperableFields info={p.prop.operable} floorDefaults={floorDefaults}
  soundDefaults={switchTypeSounds(type)} spriteAppearance={supportsSwitchSprite(type) ? { defaults: type.switchSprite } : undefined}
  onChange={(operable) => p.onPropChange({ operable })}/></div>}
{/* a container, lever or button can be locked (see game/propLocks.ts) */}
{p.prop.lock && <div className="px-2 pt-2"><LockFields info={p.prop.lock} onChange={(lock) => p.onPropChange({ lock })}/></div>}
<Section kind="prop" section="transform">
{!p.prop.fence && !flushFloor && <RotationField value={p.prop.rotation} onChange={rotation => p.onPropChange({ rotation })} />}
{!p.prop.fence && slider(t("editorBar.scale"), p.prop.scale, 0.25, 4, 0.05, (v) => p.onPropChange({ scale: v === 1 ? undefined : v }))}
{!flushFloor && slider(t("editorBar.height"), p.prop.elevation, PROP_ELEVATION_MIN, Math.max(0, p.prop.roomHeight - 0.05), PROP_ELEVATION_FINE_STEP, (v) =>
                  p.onPropChange({ elevation: v || undefined }),
                )}
</Section>
<Section kind="prop" section="look">
{p.prop.auto && <div className="flex flex-col gap-1 border border-neutral-700 p-1">
<strong className="text-neutral-200">{t("roofauto.piece", { group: p.prop.auto.group })}</strong>
<span className="text-neutral-400">{t(p.prop.auto.detached ? "roofauto.detachedInfo" : "roofauto.attached")}</span>
<div className="flex flex-wrap gap-1">
<button type="button" className={`${BUTTON} ${idle}`} onClick={() => p.onPropRoofDetach(!p.prop!.auto!.detached)}>{t(p.prop.auto.detached ? "roofauto.attach" : "roofauto.detach")}</button>
<button type="button" className={`${BUTTON} ${idle}`} onClick={p.onPropRoofRemove}>{t("roofauto.removeRoof")}</button>
</div>
</div>}
{p.prop.fence ? <FencePieceFields {...p}/> : <>
<KindChoice label={t("editorBar.prop")} value={p.prop.name} options={Object.keys(PROP_TYPES).filter(id => assetInWorld(id) && PROP_TYPES[id].kind !== "fence").map(value => ({value,label:PROP_TYPES[value].name ?? (value === PUDDLE_PROP ? t("assetTree.name.puddle_prop") : value)}))} onChange={prop => p.onPropChange({prop})}/>
{supportsPropAlpha(PROP_TYPES[p.prop.name]?.kind) && <SurfaceAlphaFields value={p.prop} onChange={p.onPropChange} />}
{p.prop.name === PUDDLE_PROP && (["speed", "amplitude", "density"] as const).map(key => {
  const { min, max } = PUDDLE_RIPPLE[key];
  return <div key={key}>{slider(t(`editorBar.puddle.${key}`), p.prop?.ripple?.[key] ?? 1, min, max, 0.05,
    value => p.onPropChange({ ripple: readPuddleRipple({ ...p.prop?.ripple, [key]: value }) }, key), 1)}</div>;
})}

{p.prop.retexturable && (
                  // (a roof wears any wall-kind set - the user's shared ones too; the other props
                  // also the sets made for props)
                  <TexturePicker
                    label={t("editorBar.texture")}
                    value={p.prop.texture ?? ""}
                    options={textureOptions(PROP_TYPES[p.prop.name]?.kind === "roof" ? textureSetsOfKind("wall").filter(id => id !== "sky") : PROP_TEXTURES, [{ value: "", label: t("editorBar.itsOwn") }])}
                    onChange={(texture) => p.onPropChange({ texture: texture || undefined })}
                  />
                )}
<button type="button" className={`${BUTTON} ${idle}`} onClick={p.onPropStack} title={t("editorBar.thePaletteSPropOnTopOf")}>{t("editorBar.stackOnTop", { v1: p.propChoice })}</button>
</>}
</Section>
<Section kind="prop" section="logic">
{chanceSlider(p.prop.chance, (chance) => p.onPropChange({ chance }))}
{PROP_TYPES[p.prop.name]?.kind === "billboard" &&
  slider(t("inspector.attachmentChanceMultiplier"), p.prop.chanceMul, 0, 4, 0.01,
    (value) => p.onPropChange({ chanceMul: value === 1 ? undefined : value }), 1)}
{linkFields(p.prop.links, p.linkIds, p.onPropChange)}
</Section>
<Section kind="prop" section="advanced">
{isBuiltinProp(p.prop.name) && (
                  <button
                    type="button"
                    className={`${BUTTON} ${idle}`}
                    onClick={() => openAssetManager("prop", p.prop!.name)}
                    title={t("editorBar.editItsTypeSizeReliefNormalStrength")}
                  >{t("editorBar.editType")}</button>
                )}
</Section>
<footer className="flex flex-wrap gap-2 border-t border-neutral-700 p-2"><button type="button" className={`${BUTTON} ${idle}`} onClick={p.onPropDelete} title={t("editorBar.delete")}>{t("editorBar.remove")}</button>
<button type="button" className={`${BUTTON} ${idle}`} onClick={p.onPropDeselect}>{t("editorBar.done")}</button></footer>
</>;
}
