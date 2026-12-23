// The Asset Manager's behaviour, combat and drop settings of an NPC (see game/actorStats.ts). An empty field is the
// NPC's own value, shown as the placeholder.
import type { ActorType } from "../game/actors";
import {
  ACTOR_DAMAGE_MAX, ACTOR_FACTIONS, ACTOR_NUMBER_STATS, LOOT_ENTRIES_MAX, FANTASY_NPCS, FANTASY_SORTS, SCIFI_NPCS,
  type ActorBehaviour, type ActorNumberStat, type ActorStats,
} from "../game/actorStats";
import { applyActorStats, lootItemIds } from "../game/actorStatsApply";
import { itemName } from "../game/itemRules";
import { activeWorld } from "../game/worlds";
import { LOOT_TABLES, type LootTable } from "../game/items";
import { t, type Key } from "../i18n";

const field = "rounded-sm border border-neutral-700 bg-neutral-900 px-2 py-1";
const button = "rounded-sm border border-neutral-700 bg-neutral-800 px-2 py-1 hover:bg-neutral-700 disabled:opacity-50";

// saved when left (or on Enter): a draft is rebuilt on every save
function Num({ value, placeholder, min, max, step, label, onCommit }: {
  value: number | undefined; placeholder?: number; min: number; max: number; step: number; label: string;
  onCommit: (value: number | undefined) => void;
}) {
  return <input key={String(value)} type="number" className={field + " w-20"} aria-label={label} defaultValue={value ?? ""}
    placeholder={placeholder === undefined ? "" : String(placeholder)} min={min} max={max} step={step}
    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
    onBlur={event => {
      const text = event.target.value;
      const next = text === "" ? undefined : Math.min(max, Math.max(min, Number(text)));
      const sound = next === undefined || Number.isFinite(next) ? next : value;
      event.target.value = String(sound ?? "");
      if (sound !== value) onCommit(sound);
    }}/>;
}

// the templates offered: this world's, and one of the other world an NPC already has
const GROUPS = [
  { world: "fantasy", title: "sorts", keys: FANTASY_SORTS },
  { world: "fantasy", title: "fantasy", keys: FANTASY_NPCS },
  { world: "scifi", title: "scifi", keys: SCIFI_NPCS },
] as const;
const offered = (current: string | undefined) => GROUPS
  .map(group => ({ ...group, keys: (group.keys as readonly ActorBehaviour[]).filter(key => (group.world === "fantasy") === (activeWorld() === "fantasy") || key === current) }))
  .filter(group => group.keys.length);

export function ActorStatsFields({ id, value, base, flags, disabled, onChange }: {
  id: string; value: ActorStats | undefined;
  // the NPC without any of these settings
  base: ActorType;
  flags: { neutral?: boolean; ambient?: boolean };
  disabled?: boolean; onChange: (stats: ActorStats | undefined) => void;
}) {
  const stats = value ?? {};
  // what an empty field means: the NPC's own value, or the copied behaviour's
  const fallback = applyActorStats(base, id, stats.behaviour ? { behaviour: stats.behaviour } : undefined, flags);
  const change = (patch: Partial<ActorStats>) => {
    const next = Object.fromEntries(Object.entries({ ...stats, ...patch }).filter(([, v]) => v !== undefined)) as ActorStats;
    onChange(Object.keys(next).length ? next : undefined);
  };
  const [low, high] = stats.damage ?? fallback.damage ?? [0, 0];
  const custom = typeof stats.loot === "object" ? stats.loot : undefined;
  const setTable = (patch: Partial<LootTable>) => change({ loot: { ...custom!, ...patch } });
  const setEntry = (index: number, patch: Partial<LootTable["entries"][number]>) =>
    setTable({ entries: custom!.entries.map((entry, i) => i === index ? { ...entry, ...patch } : entry) });
  const harmless = !!(fallback.passive || fallback.friendly) && !flags.neutral;
  const tableName = (table: string) => t(`assetManager.npcStats.table.${table}` as Key);
  const items = lootItemIds();
  const newEntry = () => ({ item: items[0], weight: 10, count: [1, 1] as [number, number] });

  return <details className="rounded border border-neutral-800 p-2 text-xs">
    <summary className="cursor-pointer font-semibold">{t("assetManager.npcStats.title")}</summary>
    <fieldset disabled={disabled} className="mt-2 space-y-2">
      <label className="flex flex-wrap items-center gap-2" title={t("assetManager.npcStats.behaviourHint")}>
        {t("assetManager.npcStats.behaviour")}
        <select className={field} value={stats.behaviour ?? ""}
          // (a behaviour brings its own values: the single ones set before are dropped, the drops kept)
          onChange={e => onChange(e.target.value || stats.loot !== undefined
            ? { ...(e.target.value ? { behaviour: e.target.value } : {}), ...(stats.loot !== undefined ? { loot: stats.loot } : {}) }
            : undefined)}>
          <option value="">{t("assetManager.npcStats.own")}</option>
          {offered(stats.behaviour).map(group => <optgroup key={group.title} label={t(`assetManager.npcStats.group.${group.title}`)}>
            {group.keys.map(key => <option key={key} value={key}>{t(`assetManager.npcStats.behaviour.${key}`)}</option>)}
          </optgroup>)}
        </select>
      </label>
      {harmless && <p className="text-amber-300">{t("assetManager.npcStats.harmless")}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {(activeWorld() !== "fantasy" || stats.faction) && <label className="flex items-center gap-2" title={t("assetManager.npcStats.factionHint")}>{t("assetManager.npcStats.faction")}
          <select className={field} value={stats.faction ?? ""} onChange={e => change({ faction: (e.target.value || undefined) as ActorStats["faction"] })}>
            <option value="">{t(`assetManager.npcStats.faction.${fallback.faction ?? "robot"}`)}</option>
            {ACTOR_FACTIONS.map(key => <option key={key} value={key}>{t(`assetManager.npcStats.faction.${key}`)}</option>)}
          </select>
        </label>}
        <label className="flex items-center gap-2" title={t("assetManager.npcStats.attacksAllHint")}>
          <input type="checkbox" checked={!!stats.attacksAll} onChange={e => change({ attacksAll: e.target.checked || undefined })}/>
          {t("assetManager.npcStats.attacksAll")}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={stats.melee ?? !!fallback.melee} onChange={e => change({ melee: e.target.checked })}/>
          {t("assetManager.npcStats.melee")}
        </label>
      </div>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1">
        <span>{t("assetManager.npcStats.damage")}</span>
        <span className="flex items-center gap-1">
          <Num label={t("assetManager.npcStats.damageMin")} value={stats.damage?.[0]} placeholder={fallback.damage?.[0]} min={0} max={ACTOR_DAMAGE_MAX} step={1}
            onCommit={n => change({ damage: n === undefined ? undefined : [Math.round(n), Math.max(Math.round(n), high)] })}/>
          –
          <Num label={t("assetManager.npcStats.damageMax")} value={stats.damage?.[1]} placeholder={fallback.damage?.[1]} min={0} max={ACTOR_DAMAGE_MAX} step={1}
            onCommit={n => change({ damage: n === undefined ? undefined : [Math.min(low, Math.round(n)), Math.round(n)] })}/>
        </span>
        {(Object.keys(ACTOR_NUMBER_STATS) as ActorNumberStat[]).map(key => <label key={key} className="contents">
          <span>{t(`assetManager.npcStats.${key}`)}</span>
          <span><Num label={t(`assetManager.npcStats.${key}`)} value={stats[key]} placeholder={fallback[key]} {...ACTOR_NUMBER_STATS[key]}
            onCommit={n => change({ [key]: n })}/></span>
        </label>)}
      </div>
      <label className="flex flex-wrap items-center gap-2">{t("assetManager.npcStats.loot")}
        <select className={field} value={custom ? "custom" : stats.loot as string | undefined ?? ""} onChange={e => {
          const next = e.target.value;
          change({ loot: next === "custom" ? { rolls: [1, 1], empty: 0, entries: [newEntry()] } : next || undefined });
        }}>
          <option value="">{t("assetManager.npcStats.lootOwn", { name: fallback.loot && LOOT_TABLES[fallback.loot] && !fallback.loot.startsWith("npc:") ? tableName(fallback.loot) : t("assetManager.npcStats.lootNone") })}</option>
          <option value="none">{t("assetManager.npcStats.lootNone")}</option>
          {Object.keys(LOOT_TABLES).filter(table => !table.startsWith("npc:")).map(table => <option key={table} value={table}>{tableName(table)}</option>)}
          <option value="custom">{t("assetManager.npcStats.lootCustom")}</option>
        </select>
      </label>
      {custom && <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-1">
          {t("assetManager.npcStats.rolls")}
          <Num label={t("assetManager.npcStats.rolls")} value={custom.rolls[0]} min={0} max={20} step={1}
            onCommit={n => setTable({ rolls: [Math.round(n ?? 1), Math.max(Math.round(n ?? 1), custom.rolls[1])] })}/>
          –
          <Num label={t("assetManager.npcStats.rolls")} value={custom.rolls[1]} min={0} max={20} step={1}
            onCommit={n => setTable({ rolls: [Math.min(custom.rolls[0], Math.round(n ?? 1)), Math.round(n ?? 1)] })}/>
          <span className="ml-2">{t("assetManager.npcStats.empty")}</span>
          <Num label={t("assetManager.npcStats.empty")} value={Math.round(custom.empty * 100)} min={0} max={100} step={5}
            onCommit={n => setTable({ empty: (n ?? 0) / 100 })}/>
        </div>
        {custom.entries.map((entry, index) => <div key={index} className="flex flex-wrap items-center gap-1">
          <select className={field} aria-label={t("assetManager.npcStats.item")} value={entry.item} onChange={e => setEntry(index, { item: e.target.value })}>
            {items.map(item => <option key={item} value={item}>{itemName(item)}</option>)}
          </select>
          {t("assetManager.npcStats.weight")}
          <Num label={t("assetManager.npcStats.weight")} value={entry.weight} min={0} max={1000} step={1}
            onCommit={n => setEntry(index, { weight: n ?? 1 })}/>
          {t("assetManager.npcStats.count")}
          <Num label={t("assetManager.npcStats.count")} value={entry.count[0]} min={0} max={999} step={1}
            onCommit={n => setEntry(index, { count: [Math.round(n ?? 1), Math.max(Math.round(n ?? 1), entry.count[1])] })}/>
          –
          <Num label={t("assetManager.npcStats.count")} value={entry.count[1]} min={0} max={999} step={1}
            onCommit={n => setEntry(index, { count: [Math.min(entry.count[0], Math.round(n ?? 1)), Math.round(n ?? 1)] })}/>
          <button type="button" className={button} disabled={custom.entries.length < 2} aria-label={t("assetManager.npcStats.removeItem")}
            onClick={() => setTable({ entries: custom.entries.filter((_, i) => i !== index) })}>✕</button>
        </div>)}
        <button type="button" className={button} disabled={custom.entries.length >= LOOT_ENTRIES_MAX}
          onClick={() => setTable({ entries: [...custom.entries, newEntry()] })}>{t("assetManager.npcStats.addItem")}</button>
      </div>}
    </fieldset>
  </details>;
}
