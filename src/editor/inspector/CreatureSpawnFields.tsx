import { useContext, useId, useMemo, useState } from "react";
import { ACTOR_TYPES } from "../../game/actors";
import { MAX_CREATURE_COUNT, type CreatureSpawnSpec } from "../../game/creatureSpawns";
import type { AttachmentWhen } from "../../game/propAttachments";
import { PROP_TYPES } from "../../game/props";
import { assetInWorld, type WorldId } from "../../game/worlds";
import { dictionaryText, getLang, t } from "../../i18n";
import { TEXTURE_SETS } from "../../render/textureSets";
import { NumberField } from "../NumberField";
import { useSharedPropVersion } from "../sharedProps";
import { useTextureVersion } from "../textureLibrary";
import { texturePerchesOf } from "../texturePerches";
import { BUTTON, CommitContext, idle } from "./parts";

const button = `${BUTTON} ${idle}`;
const input = "min-w-0 rounded-sm border border-neutral-700 bg-neutral-800 px-1 py-0.5";
const conditions = ["night", "dusk", "day", "rain", "snow", "flag"] as const;
const actorName = (id: string) => {
  const name = ACTOR_TYPES[id]?.name ?? id;
  return dictionaryText(`assetTree.name.${name}`, getLang()) ?? name;
};
type Modifier = NonNullable<CreatureSpawnSpec["chance"]["mods"]>[number];

function tagSuggestions(world: WorldId): string[] {
  const tags = new Set<string>();
  for (const [id, prop] of Object.entries(PROP_TYPES)) {
    if (assetInWorld(id, world)) for (const perch of prop.perches ?? []) for (const tag of perch.tags) tags.add(tag);
  }
  for (const id of Object.keys(TEXTURE_SETS)) {
    if (!assetInWorld(id, world)) continue;
    for (const perch of texturePerchesOf(id) ?? []) for (const tag of perch.tags) tags.add(tag);
  }
  return [...tags].sort((a, b) => a.localeCompare(b));
}

function CreatureTags({ tags = [], suggestions, onChange }: {
  tags?: string[];
  suggestions: string[];
  onChange: (tags: string[] | undefined) => void;
}) {
  const listId = useId();
  const [text, setText] = useState("");
  const tag = text.trim();
  const add = () => {
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
    setText("");
  };
  return <div className="space-y-1">
    {!!tags.length && <div className="flex flex-wrap gap-1">
      {tags.map(value => <button key={value} type="button" className={button}
        aria-label={t("inspector.creature.removeTag", { tag: value })} onClick={() => {
          const next = tags.filter(other => other !== value);
          onChange(next.length ? next : undefined);
        }}>{value} ×</button>)}
    </div>}
    <div className="flex flex-wrap gap-1">
      <label className="flex-1">{t("inspector.creature.tags")}
        <input type="text" className={input} list={listId} value={text}
          onChange={event => setText(event.currentTarget.value)}/>
      </label>
      <datalist id={listId}>
        {suggestions.filter(value => !tags.includes(value)).map(value => <option key={value} value={value}/>)}
      </datalist>
      <button type="button" className={button} disabled={!tag || tags.includes(tag)} onClick={add}>{t("inspector.creature.addTag")}</button>
    </div>
  </div>;
}

function CreatureModifiers({ mods = [], onChange }: { mods?: Modifier[]; onChange: (mods: Modifier[]) => void }) {
  const commit = useContext(CommitContext);
  const write = (next: Modifier[]) => { onChange(next); commit(); };
  return <div className="space-y-1">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <span>{t("inspector.creature.mods")}</span>
      <button type="button" className={button} onClick={() => write([...mods, { when: "night", mul: 1 }])}>
        {t("inspector.creature.addMod")}
      </button>
    </div>
    {mods.map((mod, index) => {
      const flag = mod.when.startsWith("flag:") ? mod.when.slice(5) : undefined;
      const patch = (change: Partial<Modifier>) => mods.map((value, i) => i === index ? { ...value, ...change } : value);
      return <div key={index} className="space-y-1 rounded border border-neutral-700 p-1">
        <div className="flex gap-1">
          <label className="flex-1">{t("inspector.creature.condition")}
            <select aria-label={t("inspector.creature.condition")} className={input} value={flag === undefined ? mod.when : "flag"}
              onChange={event => {
                const when = event.currentTarget.value;
                write(patch({ when: (when === "flag" ? "flag:story_flag" : when) as AttachmentWhen }));
              }}>
              {conditions.map(when => <option key={when} value={when}>{t(`inspector.creature.${when}`)}</option>)}
            </select>
          </label>
          <button type="button" className={button} aria-label={t("inspector.creature.removeMod")}
            onClick={() => write(mods.filter((_, i) => i !== index))}>×</button>
        </div>
        {flag !== undefined && <label>{t("inspector.creature.flagName")}
          <input key={flag} type="text" className={input} defaultValue={flag} onBlur={event => {
            const name = event.currentTarget.value.trim() || flag;
            event.currentTarget.value = name;
            if (name !== flag) write(patch({ when: `flag:${name}` }));
          }}/>
        </label>}
        <NumberField label={t("inspector.creature.multiplier")} value={mod.mul} min={0} max={20} step={.01}
          onChange={mul => onChange(patch({ mul }))} onCommit={commit}/>
      </div>;
    })}
  </div>;
}

export function CreatureSpawnFields({ rows = [], world, onChange }: {
  rows?: CreatureSpawnSpec[];
  world: WorldId;
  onChange: (rows: CreatureSpawnSpec[] | undefined) => void;
}) {
  const commit = useContext(CommitContext);
  const propVersion = useSharedPropVersion();
  const textureVersion = useTextureVersion();
  const actors = Object.keys(ACTOR_TYPES).filter(id => assetInWorld(id, world) && !ACTOR_TYPES[id].wisp && !ACTOR_TYPES[id].salamander)
    .sort((a, b) => actorName(a).localeCompare(actorName(b), getLang()));
  const suggestions = useMemo(() => tagSuggestions(world), [world, propVersion, textureVersion]);
  const [selection, setSelection] = useState(0);
  const index = Math.min(selection, rows.length - 1);
  const row = rows[index];
  const firstActor = actors[0];
  const patch = (change: Partial<CreatureSpawnSpec>) =>
    onChange(rows.map((value, i) => i === index ? { ...value, ...change } : value));
  const edit = (change: Partial<CreatureSpawnSpec>) => { patch(change); commit(); };

  return <>
    {!!rows.length && <label>{t("inspector.creature.rows")}
      <select aria-label={t("inspector.creature.rows")} value={index} onChange={event => setSelection(Number(event.currentTarget.value))}>
        {rows.map(({ actor }, i) => <option key={i} value={i}>
          {t("inspector.creature.row", { n: i + 1, actor: actorName(actor) })}
        </option>)}
      </select>
    </label>}
    <div className="flex flex-wrap gap-1">
      <button type="button" className={button} disabled={!firstActor} onClick={() => {
        onChange([...rows, { actor: firstActor, chance: { base: 1 }, max: 1 }]);
        setSelection(rows.length);
        commit();
      }}>{t("inspector.creature.add")}</button>
      {row && <button type="button" className={button} onClick={() => {
        const next = rows.filter((_, i) => i !== index);
        onChange(next.length ? next : undefined);
        setSelection(Math.max(0, Math.min(index, next.length - 1)));
        commit();
      }}>{t("inspector.creature.remove")}</button>}
    </div>
    {row && <div key={index} className="space-y-2">
      <label>{t("inspector.creature.actor")}
        <select aria-label={t("inspector.creature.actor")} value={row.actor} onChange={event => edit({ actor: event.currentTarget.value })}>
          {(actors.includes(row.actor) ? actors : [row.actor, ...actors]).map(id =>
            <option key={id} value={id}>{actorName(id)}</option>)}
        </select>
      </label>
      <CreatureTags tags={row.tags} suggestions={suggestions} onChange={tags => edit({ tags })}/>
      <NumberField label={t("inspector.creature.base")} value={row.chance.base * 100} unit="%" min={0} max={100} step={.1}
        slider onChange={base => patch({ chance: { ...row.chance, base: base / 100 } })} onCommit={commit}/>
      <CreatureModifiers mods={row.chance.mods} onChange={mods => patch({ chance: { ...row.chance, mods } })}/>
      <NumberField label={t("inspector.creature.max")} value={row.max} min={0} max={MAX_CREATURE_COUNT}
        onChange={max => patch({ max })} onCommit={commit}/>
      <label><input type="checkbox" checked={!!row.respawn} onChange={event =>
        edit({ respawn: event.currentTarget.checked ? { min: 20, max: 40 } : undefined })}/>
        {t("inspector.creature.respawn")}
      </label>
      {row.respawn && <CreatureRespawn value={row.respawn} onChange={respawn => patch({ respawn })}/>}
    </div>}
  </>;
}

function CreatureRespawn({ value, onChange }: {
  value: NonNullable<CreatureSpawnSpec["respawn"]>;
  onChange: (respawn: NonNullable<CreatureSpawnSpec["respawn"]>) => void;
}) {
  const commit = useContext(CommitContext);
  const unit = t("inspector.creature.minutes");
  return <>
    <NumberField label={t("inspector.creature.respawnMin")} value={value.min} min={0} unit={unit} step={.1}
      onChange={min => onChange({ min, max: Math.max(min, value.max) })} onCommit={commit}/>
    <NumberField label={t("inspector.creature.respawnMax")} value={value.max} min={0} unit={unit} step={.1}
      onChange={max => onChange({ max, min: Math.min(max, value.min) })} onCommit={commit}/>
  </>;
}
