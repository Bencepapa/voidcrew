import { t } from "../../i18n";
import type { EditorBarProps } from "../EditorBar";
import { KindChoice, Section, slider, chanceSlider, linkFields, CommitInput, BUTTON, idle, doorLock } from "./parts";

import { DOOR_EDGE_OFFSET } from "../../game/map";
import { doorTextureOptions, doorType, useDoorCatalog } from "../sharedDoorTypes";
import { useTextureVersion } from "../textureLibrary";
import { TexturePicker, textureOptions } from "../TexturePicker";
import { DoorSoundFields } from "../DoorSoundFields";
import { ITEM_TYPES } from "../../game/items";

// a door's own leaf or frame texture: unset (the door type's) or one of the door / wall textures
function DoorTexture({ field, value, textures, onChange }: {
  field: "leafTexture" | "frameTexture"; value: string | undefined;
  textures: [string, { label: string }][]; onChange: (id: string | undefined) => void;
}) {
  const label = t(field === "leafTexture" ? "editorBar.doorLeafTexture" : "editorBar.doorFrameTexture");
  // (one that no set answers to - not loaded, or gone - stays shown and can be cleared: the picker keeps the selected one)
  return <TexturePicker label={label} title={t("editorBar.doorTextureTitle", { part: label.toLowerCase() })} value={value ?? ""}
    options={textureOptions(textures.map(([id]) => id), [{ value: "", label: t("editorBar.doorTextureOfType") }])} onChange={id => onChange(id || undefined)}/>;
}

export function DoorFields(p: EditorBarProps) {
useTextureVersion();
const types = useDoorCatalog().filter(type => type.world === p.doorWorld);
if (!p.door) return null;
const own = types.find(type => type.id === p.door?.type);
const textures = doorTextureOptions(p.doorWorld);
// only items made a key on this map are offered (one key may open several doors); a set one stays listed
const keyItems = [...new Map((p.keyFlags ?? []).flatMap((k): [string, string | undefined][] => k.item ? [[k.item, k.name]] : []))];
const current = p.door.lock?.keyItem;
if (current && !keyItems.some(([id]) => id === current)) keyItems.push([current, undefined]);
return <>
<Section kind="door" section="transform">
{slider(t("editorBar.place"), p.door.offset, -DOOR_EDGE_OFFSET, DOOR_EDGE_OFFSET, 0.02, (v) =>
              p.onDoorChange({ offset: v || undefined }),
            )}
<button type="button" className={`${BUTTON} ${idle}`} onClick={() => p.onDoorChange({ offset: -DOOR_EDGE_OFFSET })}>{t("editorBar.backEdge")}</button>
<button type="button" className={`${BUTTON} ${idle}`} onClick={() => p.onDoorChange({ offset: undefined })}>{t("editorBar.middle")}</button>
<button type="button" className={`${BUTTON} ${idle}`} onClick={() => p.onDoorChange({ offset: DOOR_EDGE_OFFSET })}>{t("editorBar.frontEdge")}</button>
<button type="button" className={`${BUTTON} ${idle}`} onClick={p.onDoorFlip} title={t("editorBar.turnItRoundItStaysWhereIt")}>{t("editorBar.flipFront")}</button>
</Section>
<Section kind="door" section="look">
<KindChoice label={t("editorBar.doorType")} value={p.door.type ?? ""} options={[
  { value: "", label: t("editorBar.default") },
  ...(p.door.type && !types.some(type => type.id === p.door?.type) ? [{ value: p.door.type, label: p.door.type }] : []),
  ...types.map(type => ({ value: type.id, label: type.definition.name })),
]} onChange={type => p.onDoorChange({ type: type || undefined })}/>
<p className="text-neutral-400">{t("editorBar.doorTypeHint")}</p>
<button type="button" className={`${BUTTON} ${idle}`} onClick={() => window.dispatchEvent(new CustomEvent("voidcrew:open-asset", { detail: { sample: "door", id: own?.id ?? types[0]?.id ?? "" } }))}>{t("editorBar.doorTypeEdit")}</button>
<DoorTexture field="leafTexture" value={p.door.leafTexture} textures={textures} onChange={leafTexture => p.onDoorChange({ leafTexture })}/>
<DoorTexture field="frameTexture" value={p.door.frameTexture} textures={textures} onChange={frameTexture => p.onDoorChange({ frameTexture })}/>
{doorType(own?.id)?.model && p.door.frameTexture && <p className="text-yellow-300">{t("editorBar.doorFrameHidesModel")}</p>}
</Section>
<Section kind="door" section="logic">
<KindChoice label={t("editorBar.kind")} value={p.door.kind} options={[{value:"standard",label:t("editorBar.doorKindStandard")},{value:"lift",label:t("editorBar.doorKindLift")}]} onChange={kind => p.onDoorChange({kind:kind as "standard" | "lift"})}/>

{chanceSlider(p.door.chance, (chance) => p.onDoorChange({ chance }))}
{linkFields(p.door.links, p.linkIds, p.onDoorChange)}
</Section>
<Section kind="door" section="advanced">
<label className="flex items-center gap-1">
  <input type="checkbox" checked={p.door.mechanismOnly === true}
    onChange={event => p.onDoorChange({ mechanismOnly: event.currentTarget.checked || undefined })}/>
  {t("operable.mechanismOnly")}
</label>
<DoorSoundFields sounds={p.door.sounds} defaults={types.find(type => type.id === p.door?.type)?.definition.sounds}
  world={p.doorWorld} onChange={sounds => p.onDoorChange({ sounds })}/>
<label className="flex items-center gap-1">
              {t("editorBar.label")}<CommitInput
                value={p.door.label ?? ""}
                onCommit={(value) => p.onDoorChange({ label: value || undefined })}
                className="w-16 bg-neutral-800 border border-neutral-700 px-1"
              />
            </label>
<label className="flex items-center gap-1" title={t("editorBar.theFlagThatOpensItACode")}>
              {t("editorBar.lockKey")}<datalist id="door-key-flags">{(p.keyFlags ?? []).map((k) => <option key={k.flag} value={k.flag}>{k.name ?? ""}</option>)}</datalist><input
                type="text"
                list="door-key-flags"
                value={p.door.lock?.key ?? ""}
                onChange={(e) => p.onDoorChange({ lock: doorLock(p.door!.lock, { key: e.target.value || undefined }) })}
                className="w-20 bg-neutral-800 border border-neutral-700 px-1"
              />
            </label>
<KindChoice label={t("operable.doorKeyItem")} value={p.door.lock?.keyItem ?? ""} options={[
  { value: "", label: t("editorBar.no") },
  ...keyItems.map(([value, name]) => ({ value, label: name ?? ITEM_TYPES[value]?.name ?? value })),
]} onChange={keyItem => p.onDoorChange({ lock: doorLock(p.door!.lock, { keyItem: keyItem || undefined }) })}/>
{!keyItems.length && <span className="text-neutral-400">{t("operable.doorNoKeyItems")}</span>}
<KindChoice label={t(p.door.lock?.keyItem && !p.door.lock.code ? "operable.doorPickDifficulty" : "editorBar.hack")}
  value={String(p.door.lock?.hack ?? 0)} options={(["no","easy","hard","veryHard"] as const).map((key,i) => ({value:String(i),label:t(`editorBar.${key}`)}))}
  onChange={v => p.onDoorChange({lock:doorLock(p.door!.lock,{hack:Number(v) || undefined})})}/>
<label className="flex items-center gap-1" title={t("editorBar.aKeypadItsCodeANewOne")}>
              <input
                type="checkbox"
                checked={!!p.door.lock?.code}
                onChange={(e) => p.onDoorChange({ lock: doorLock(p.door!.lock, { code: e.target.checked || undefined }) })}
              />
              {t("editorBar.code")}</label>
{p.door.lock &&
              slider(t("editorBar.locked"), p.door.lock.chance ?? 1, 0, 1, 0.05, (v) =>
                p.onDoorChange({ lock: doorLock(p.door!.lock, { chance: v >= 1 ? undefined : v }) }),
              )}
{p.door.lock && (
              <label className="flex items-center gap-1" title={t("editorBar.whatThePartyIsToldAtThe")}>
                {t("editorBar.says")}<input
                  type="text"
                  value={p.door.lock.message ?? ""}
                  placeholder={t("editorBar.itSLocked")}
                  onChange={(e) => p.onDoorChange({ lock: doorLock(p.door!.lock, { message: e.target.value || undefined }) })}
                  className="w-32 bg-neutral-800 border border-neutral-700 px-1"
                />
              </label>
            )}
</Section>
<footer className="flex flex-wrap gap-2 border-t border-neutral-700 p-2"><button type="button" className={`${BUTTON} ${idle}`} onClick={p.onDoorDelete} title={t("editorBar.delete")}>{t("editorBar.remove")}</button>
<button type="button" className={`${BUTTON} ${idle}`} onClick={p.onDoorDeselect}>{t("editorBar.done")}</button></footer>
</>;
}
