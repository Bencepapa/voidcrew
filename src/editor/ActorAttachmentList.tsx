import { itemName } from "../game/itemRules";
import { ITEM_TYPES } from "../game/items";
import { MAX_ACTOR_ATTACHMENTS, type ActorAttachment } from "../game/actorAttachments";
import type { AttachmentChance, AttachmentWhen } from "../game/propAttachments";
import { assetInWorld, type WorldId } from "../game/worlds";
import { t } from "../i18n";
import { AttachmentGripPicker } from "./AttachmentGripPicker";
import { attachmentArtGrip } from "../render/attachmentArtGrip";
import { attachmentButton, attachmentField, attachmentLabel as label } from "./attachmentEditorLabels";
import { NumberField } from "./NumberField";
import { attachmentPreviewArt } from "./PropAttachmentFields";
import { propTextures } from "./sharedProps";

type Modifier = NonNullable<AttachmentChance["mods"]>[number];
const conditions = ["day", "dusk", "night", "rain", "snow", "flag"] as const;

function ChanceFields({ chance = { base: 1 }, onChange, disabled }: {
  chance?: AttachmentChance;
  onChange: (chance: AttachmentChance) => void;
  disabled: boolean;
}) {
  const mods = chance.mods ?? [];
  const setMods = (next: Modifier[]) => onChange({ ...chance, mods: next });
  return <div className="space-y-2">
    <NumberField className="max-w-sm" disabled={disabled} label={label("base")} value={chance.base * 100} min={0} max={100} step={1} unit="%"
      onChange={base => onChange({ ...chance, base: base / 100 })}/>
    <div className="flex flex-wrap items-center gap-2">
      <span>{label("mods")}</span>
      <button type="button" className={attachmentButton} onClick={() => setMods([...mods, { when: "night", mul: 1 }])}>
        {label("addModifier")}
      </button>
    </div>
    {mods.map((mod, index) => {
      const flag = mod.when.startsWith("flag:");
      const flagName = mod.when.slice(5);
      const patch = (change: Partial<Modifier>) => setMods(mods.map((row, i) => i === index ? { ...row, ...change } : row));
      return <div key={index} className="flex flex-wrap items-end gap-2">
        <label>{label("condition")} <select className={attachmentField} value={flag ? "flag" : mod.when}
          onChange={event => patch({ when: (event.target.value === "flag" ? "flag:story_flag" : event.target.value) as AttachmentWhen })}>
          {conditions.map(condition => <option key={condition} value={condition}>{label(condition)}</option>)}
        </select></label>
        {flag && <label>{label("flagName")} <input key={flagName} className={attachmentField} defaultValue={flagName}
          onBlur={event => {
            const name = event.target.value.trim() || flagName;
            event.target.value = name;
            if (name !== flagName) patch({ when: `flag:${name}` });
          }} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}/></label>}
        <NumberField className="w-28" disabled={disabled} label={label("multiplier")} value={mod.mul} min={0} max={20} step={.01}
          onChange={mul => patch({ mul })}/>
        <button type="button" className={attachmentButton} onClick={() => setMods(mods.filter((_, i) => i !== index))}>{label("removeModifier")}</button>
      </div>;
    })}
  </div>;
}

export function ActorAttachmentList({ attachments, world, socketIds, socketName, selectedSocket, onChange }: {
  attachments: readonly ActorAttachment[];
  world: WorldId;
  socketIds: readonly string[];
  socketName: (id: string) => string;
  selectedSocket: string;
  onChange?: (attachments: ActorAttachment[]) => void;
}) {
  const textures = propTextures(world);
  const items = Object.keys(ITEM_TYPES).filter(id => assetInWorld(id, world)).sort((a, b) => itemName(a).localeCompare(itemName(b)));
  const firstItem = items[0], firstSprite = textures.keys().next().value;
  return <fieldset disabled={!onChange} className="min-w-0 space-y-2">
    <button type="button" className={attachmentButton} disabled={attachments.length >= MAX_ACTOR_ATTACHMENTS || (!firstItem && !firstSprite)}
      onClick={() => onChange?.([...attachments, {
        id: crypto.randomUUID(), socket: selectedSocket, item: firstItem, sprite: firstItem ? undefined : firstSprite,
        onDeath: firstItem ? "drop" : "vanish",
      }])}>{label("addAttachment")}</button>
    {attachments.map((att, index) => {
      const patch = (change: Partial<ActorAttachment>) =>
        onChange?.(attachments.map((row, i) => i === index ? { ...row, ...change } : row));
      const itemOptions = new Set([...(att.item ? [att.item] : []), ...(att.pickup ? [att.pickup] : []), ...items]);
      const textureOptions = new Set([...(att.sprite ? [att.sprite] : []), ...textures.keys()]);
      const art = attachmentPreviewArt(att);
      return <details key={att.id} className="rounded border border-neutral-700 bg-neutral-950 p-2">
        <summary className="cursor-pointer font-semibold">
          {t("assetManager.npcAttachments.entry", { n: index + 1, art: att.sprite ? textures.get(att.sprite)?.label ?? att.sprite : att.item ? itemName(att.item) : label("art") })}
        </summary>
        <div className="mt-2 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-0 flex-col gap-1">{label("art")}
              <select className={attachmentField + " max-w-full"} value={att.sprite ? `sprite:${att.sprite}` : `item:${att.item}`}
                onChange={event => {
                  const key = event.target.value;
                  const sprite = key.startsWith("sprite:");
                  patch({ sprite: sprite ? key.slice(7) : undefined, item: sprite ? undefined : key.slice(5), grip: undefined,
                    onDeath: sprite && !att.pickup ? "vanish" : att.onDeath });
                }}>
                <optgroup label={label("items")}>
                  {[...itemOptions].map(key => <option key={key} value={`item:${key}`}>{itemName(key)}</option>)}
                </optgroup>
                <optgroup label={label("sprites")}>
                  {[...textureOptions].map(key => <option key={key} value={`sprite:${key}`}>{textures.get(key)?.label ?? key}</option>)}
                </optgroup>
              </select>
            </label>
            <label className="flex flex-col gap-1">{label("socket")} <select className={attachmentField} value={att.socket}
              onChange={event => patch({ socket: event.target.value })}>
              {[...new Set([...socketIds, att.socket])].map(id => <option key={id} value={id}>{socketName(id)}</option>)}
            </select></label>
            <NumberField className="w-32" disabled={!onChange} label={label("scale")} value={att.scale ?? 1} min={.05} max={4} step={.01}
              onChange={scale => patch({ scale })}/>
          </div>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={att.scaleWithActor !== false}
            onChange={event => patch({ scaleWithActor: event.target.checked })}/>{label("scaleWithActor")}</label>
          <div className="flex flex-wrap items-end gap-2">
            <label>{label("onDeath")} <select className={attachmentField} value={att.onDeath ?? "drop"}
              onChange={event => patch({ onDeath: event.target.value as ActorAttachment["onDeath"] })}>
              <option value="drop">{label("drop")}</option><option value="vanish">{label("vanish")}</option>
            </select></label>
            {(att.onDeath ?? "drop") === "drop" && <label>{label("dropItem")} <select className={attachmentField} value={att.pickup === null ? "" : att.pickup ?? (att.item ? "@shown" : "")}
              onChange={event => patch({ pickup: event.target.value === "@shown" ? undefined : event.target.value || null })}>
              <option value="">{label("none")}</option>
              {att.item && <option value="@shown">{label("shownItem")}</option>}
              {[...itemOptions].map(key => <option key={key} value={key}>{itemName(key)}</option>)}
            </select></label>}
          </div>
          <ChanceFields chance={att.chance} disabled={!onChange} onChange={chance => patch({ chance })}/>
          {art && <AttachmentGripPicker url={art.paths.diffuse} value={att.grip ?? attachmentArtGrip(att)}
            hint={label("editAssetGrip")}/>}
          <button type="button" className={attachmentButton} onClick={() => onChange?.(attachments.filter(row => row.id !== att.id))}>
            {label("removeAttachment")}
          </button>
        </div>
      </details>;
    })}
  </fieldset>;
}
