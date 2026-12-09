import { useState } from "react";
import { itemName } from "../game/itemRules";
import { ITEM_TYPES } from "../game/items";
import type { AttachmentContext } from "../game/mapEnvironment";
import { attachmentChance, type AttachmentWhen, type PropAttachment } from "../game/propAttachments";
import { assetInWorld, type WorldId } from "../game/worlds";
import { formatNumber, t } from "../i18n";
import { pickupTexture, sharedImage } from "../render/sharedImages";
import { TEXTURE_SETS, textureFolder, type TextureSetPaths } from "../render/textureSets";
import { ITEM_GLOW, ITEM_HEIGHT } from "../render/viewport/loot";
import { searchAnchor } from "../search/searchAnchor";
import { AttachmentAnchorPicker } from "./AttachmentAnchorPicker";
import { NumberField } from "./NumberField";
import { propTextures } from "./sharedProps";

const limit = 12;
const conditions = ["day", "dusk", "night", "rain", "snow", "flag"] as const;
const field = "w-full min-w-0 rounded border border-neutral-700 bg-neutral-900 px-1 py-0.5";
const button = "rounded border border-neutral-700 bg-neutral-800 px-2 py-1 hover:bg-neutral-700 aria-pressed:border-amber-400 disabled:opacity-40";
type Chance = NonNullable<PropAttachment["chance"]>;
type Modifier = NonNullable<Chance["mods"]>[number];

export function attachmentPreviewArt(att: Partial<Pick<PropAttachment, "sprite" | "item" | "pickup">>) {
  if (att.sprite) {
    const paths = (TEXTURE_SETS as Record<string, TextureSetPaths>)[att.sprite] ?? textureFolder(att.sprite);
    return { paths, height: .2, glow: 0 };
  }
  const item = att.item ?? att.pickup;
  if (!item || !Object.hasOwn(ITEM_TYPES, item)) return;
  const pickup = sharedImage(item)?.pickup;
  return { paths: pickupTexture(item), height: pickup?.height ?? ITEM_HEIGHT, glow: pickup?.glow ?? ITEM_GLOW };
}

export function PropAttachmentFields({ attachments = [], world, texture, image, context, disabled = false, onChange }: {
  attachments?: readonly PropAttachment[];
  world: WorldId;
  texture?: string;
  image?: string;
  context: AttachmentContext;
  disabled?: boolean;
  onChange?: (attachments: PropAttachment[]) => void;
}) {
  const [selected, setSelected] = useState<string>();
  const active = attachments.find(att => att.id === selected);
  const textures = propTextures(world);
  const items = Object.keys(ITEM_TYPES).filter(id => assetInWorld(id, world)).sort((a, b) => itemName(a).localeCompare(itemName(b)));
  const firstItem = items[0];
  const firstTexture = texture && textures.has(texture) ? texture : textures.keys().next().value;
  const locked = disabled || !onChange;
  const full = attachments.length >= limit;
  const picture = image || (texture ? textures.get(texture)?.diffuse ?? textureFolder(texture).diffuse : undefined);

  function write(next: PropAttachment[]) {
    if (!locked) onChange?.(next);
  }

  function patch(id: string, changes: Partial<PropAttachment>) {
    write(attachments.map(att => att.id === id ? { ...att, ...changes } : att));
  }

  function append(att: Omit<PropAttachment, "id">) {
    if (locked || full) return;
    const id = crypto.randomUUID();
    write([...attachments, { ...att, id }]);
    setSelected(id);
  }

  function reorder(index: number, direction: number) {
    const next = [...attachments];
    const other = index + direction;
    [next[index], next[other]] = [next[other], next[index]];
    write(next);
  }

  return <fieldset disabled={locked} className="min-w-0 space-y-2 rounded border border-neutral-700 p-2 text-xs">
    <legend {...searchAnchor("assetManager.attachments.title")} className="px-1 font-semibold">{t("assetManager.attachments.title")}</legend>
    <div className="flex flex-wrap gap-1">
      <button type="button" className={button} disabled={full || (!firstTexture && !firstItem)} onClick={() =>
        append({ anchor: { u: .5, v: .5 }, pickup: null, ...(firstTexture ? { sprite: firstTexture } : { item: firstItem }), scale: .5 })}>
        {t("assetManager.attachments.addDecoration")}
      </button>
      <button type="button" className={button} disabled={full || !firstItem} onClick={() =>
        append({ anchor: { u: .5, v: .5 }, pickup: firstItem, scale: .5 })}>
        {t("assetManager.attachments.addPickup")}
      </button>
    </div>
    <AttachmentAnchorPicker image={picture} attachments={attachments} activeId={active?.id} disabled={locked}
      artUrl={att => attachmentPreviewArt(att)?.paths.diffuse} onSelect={setSelected} onChange={(id, anchor) => patch(id, { anchor })}/>
    {attachments.map((att, index) => {
      const { id } = att;
      const chance = att.chance ?? { base: 1 };
      const mods = chance.mods ?? [];
      const art = att.sprite ? `sprite:${att.sprite}` : att.item ? `item:${att.item}` : "";
      const itemOptions = new Set([att.item, att.pickup, ...items].filter((key): key is string => !!key));
      const textureOptions = new Set([att.sprite, ...textures.keys()].filter((key): key is string => !!key));
      const edit = (changes: Partial<PropAttachment>) => patch(id, changes);
      const setMods = (next: Modifier[]) => edit({ chance: { ...chance, mods: next } });
      return <section key={id} className="space-y-2 rounded border border-neutral-700 p-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <strong>{t("assetManager.attachments.entry", { n: index + 1 })}</strong>
          <output className="text-amber-200">{t("assetManager.attachments.effective", { value: formatNumber(attachmentChance(att, context) * 100, 2) })}</output>
        </div>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={button} aria-pressed={active?.id === id} disabled={!picture} onClick={() => setSelected(id)}>{t("assetManager.attachments.anchor")}</button>
          <button type="button" className={button} disabled={full} onClick={() => append(att)}>{t("assetManager.attachments.duplicate")}</button>
          <button type="button" className={button} disabled={index === 0} onClick={() => reorder(index, -1)} aria-label={t("assetManager.attachments.moveUp")}>↑</button>
          <button type="button" className={button} disabled={index === attachments.length - 1} onClick={() => reorder(index, 1)} aria-label={t("assetManager.attachments.moveDown")}>↓</button>
          <button type="button" className={button} onClick={() => write(attachments.filter(row => row.id !== id))}>{t("assetManager.attachments.delete")}</button>
        </div>
        <label className="block">{t("assetManager.attachments.art")}
          <select {...searchAnchor("assetManager.attachments.art")} className={field} value={art} onChange={event => {
            const value = event.target.value;
            edit({ sprite: value.startsWith("sprite:") ? value.slice(7) : undefined, item: value.startsWith("item:") ? value.slice(5) : undefined });
          }}>
            {(att.pickup || !art) && <option value="" disabled={!att.pickup}>{t(att.pickup ? "assetManager.attachments.pickupArt" : "assetManager.attachments.chooseArt")}</option>}
            <optgroup label={t("assetManager.textures")}>
              {[...textureOptions].map(key => <option key={key} value={`sprite:${key}`}>{textures.get(key)?.label ?? key}</option>)}
            </optgroup>
            <optgroup label={t("assetManager.pickups")}>
              {[...itemOptions].map(key => <option key={key} value={`item:${key}`}>{itemName(key)}</option>)}
            </optgroup>
          </select>
        </label>
        <label className="block">{t("assetManager.attachments.pickup")}
          <select {...searchAnchor("assetManager.attachments.pickup")} className={field} value={att.pickup ?? ""} onChange={event => {
            const pickup = event.target.value;
            edit(pickup ? { pickup } : { pickup: null, item: att.item ?? (att.sprite ? undefined : att.pickup ?? undefined), respawn: undefined });
          }}>
            <option value="">{t("assetManager.attachments.decoration")}</option>
            {[...itemOptions].map(key => <option key={key} value={key}>{itemName(key)}</option>)}
          </select>
        </label>
        {att.pickup && <NumberField disabled={locked} label={t("assetManager.attachments.count")} value={att.count ?? 1}
          min={1} max={Number.MAX_SAFE_INTEGER} onChange={count => edit({ count })}/>}
        <NumberField disabled={locked} label={t("assetManager.attachments.scale")} value={att.scale ?? 1}
          min={.05} max={4} step={.01} onChange={scale => edit({ scale })}/>
        <NumberField disabled={locked} label={t("assetManager.attachments.depth")} value={att.offsetZ ?? .01}
          min={0} max={.2} step={.001} onChange={offsetZ => edit({ offsetZ })}/>
        <label className="block"><input type="checkbox" checked={att.flipX ?? false} onChange={event => edit({ flipX: event.target.checked })}/> {t("assetManager.attachments.flip")}</label>
        <label className="block">{t("assetManager.attachments.base", { value: formatNumber(chance.base * 100, 2) })}
          <input {...searchAnchor("assetManager.attachments.base")} className="block w-full" type="range" min={0} max={100} step={1} value={chance.base * 100}
            onChange={event => edit({ chance: { ...chance, base: event.target.valueAsNumber / 100 } })}/>
        </label>
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span {...searchAnchor("assetManager.attachments.mods")}>{t("assetManager.attachments.mods")}</span>
            <button type="button" className={button} onClick={() => setMods([...mods, { when: "night", mul: 1 }])}>{t("assetManager.attachments.addModifier")}</button>
          </div>
          {mods.map((mod, modIndex) => {
            const flag = mod.when.startsWith("flag:");
            const update = (patch: Partial<Modifier>) => setMods(mods.map((row, i) => i === modIndex ? { ...row, ...patch } : row));
            const flagName = mod.when.slice(5);
            return <div key={modIndex} className="grid gap-1">
              <div className="flex gap-1">
                <select aria-label={t("assetManager.attachments.condition")} className={field} value={flag ? "flag" : mod.when}
                  onChange={event => update({ when: (event.target.value === "flag" ? "flag:story_flag" : event.target.value) as AttachmentWhen })}>
                  {conditions.map(when => <option key={when} value={when}>{t(`assetManager.attachments.${when}`)}</option>)}
                </select>
                <button type="button" className={button} aria-label={t("assetManager.attachments.removeModifier")} onClick={() => setMods(mods.filter((_, i) => i !== modIndex))}>×</button>
              </div>
              {flag && <label>{t("assetManager.attachments.flagName")}
                <input key={flagName} className={field} defaultValue={flagName} onBlur={event => {
                  const name = event.target.value.trim();
                  event.target.value = name || flagName;
                  if (name && name !== flagName) update({ when: `flag:${name}` });
                }} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}/>
              </label>}
              <label className="flex items-center justify-between gap-2">{t("assetManager.attachments.multiplier")}
                <input type="number" className={field + " max-w-24"} min={0} max={20} step={.01} value={mod.mul}
                  onChange={event => {
                    const mul = event.currentTarget.valueAsNumber;
                    if (Number.isFinite(mul)) update({ mul: Math.min(20, Math.max(0, mul)) });
                  }}/>
              </label>
            </div>;
          })}
        </div>
        {att.pickup && <div {...searchAnchor("assetManager.attachments.respawn")} className="space-y-1">
          <label><input type="checkbox" checked={!att.respawn} onChange={event =>
            edit({ respawn: event.target.checked ? undefined : { min: 20, max: 40 } })}/> {t("assetManager.attachments.noRespawn")}</label>
          {att.respawn && <>
            <NumberField disabled={locked} label={t("assetManager.attachments.respawnMin")} value={att.respawn.min} min={0} unit={t("assetManager.attachments.minutes")}
              onChange={min => edit({ respawn: { min, max: Math.max(min, att.respawn!.max) } })}/>
            <NumberField disabled={locked} label={t("assetManager.attachments.respawnMax")} value={att.respawn.max} min={0} unit={t("assetManager.attachments.minutes")}
              onChange={max => edit({ respawn: { max, min: Math.min(max, att.respawn!.min) } })}/>
            <p className="text-neutral-400">{t("assetManager.attachments.respawnHint")}</p>
          </>}
        </div>}
      </section>;
    })}
  </fieldset>;
}
