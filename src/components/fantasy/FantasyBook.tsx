// The fantasy screen's left column under the map: what the mode buttons choose - the spell book, the
// journal, the backpack (the party's inventory, see game/inventory.ts) or the workshop. Coordinates are
// the book box's own (the mockup's minus the map above it, concept/ui-review/mockup/mockup.js).
import { useEffect, useState } from "react";
import { t, type Key } from "../../i18n";
import { PACK_COLS, locKey, packLoc, pouchOf, sortPack, sortPouch, usedCells, type Slot, countOf } from "../../game/inventory";
import { INGREDIENTS } from "../../game/ingredients";
import { changeInventory, useInventory, getInventory } from "../../game/inventoryStore";
import { itemName } from "../../game/itemRules";
import { stacksText } from "../../game/items";
import { QtyPopover, SlotGrid, moveInInventory, splitInInventory } from "../InventorySlots";
import { useDropOverPack } from "../slotDrag";
import { BAG_FILTERS, itemFrameKind, matchesFilter, type BagFilter } from "./itemFrameKind";
import { fantasyArt } from "./fantasyArt";
import { fantasyUiState, setFantasyUiState, type BookMode } from "./fantasyUiState";
import { usePressInfo } from "./usePressInfo";
import type { Crewmate } from "../../game/types";
import { gameClock } from "../../game/clock";
import { BOOK_PAGES, KNOWN_SPELLS, SPELLS, castProblem, castsLeft, pageRarity, spellComponent } from "../../game/spells";
import { spellCooldown, spellReadyAt, useSpellCooldowns } from "../../game/spellStore";
import { useWorkshop } from "../../game/workshopStore";
import { storyQuestLog, useStoryRevision } from "../../game/story/storyRuntime";

const MARKS = ["s5-00", "s5-01", "s5-03", "s5-05", "s5-07", "s5-09"];

// the bookmarks on the book's right edge
function Marks<K extends string>({ keys, label, on, onPick, mobile }: { keys: readonly K[]; label: (key: K) => string; on: K; onPick: (key: K) => void; mobile?: boolean }) {
  return (
    <>
      {keys.map((key, i) => (
        <button key={key} type="button" className={`fui-mark small${key === on ? " on" : ""}`} aria-pressed={key === on}
          style={{ left: 376, top: 36 + i * (mobile ? 80 : 70), backgroundImage: `url(${fantasyArt(key === on ? "s5-06" : MARKS[i])})` }} onClick={() => onPick(key)}>
          {label(key)}
        </button>
      ))}
    </>
  );
}

// the stacks first by kind (weapons, armour, consumables, quest items, the rest), then by name
const sortRank = (item: string) => itemFrameKind(item) || 9;

// the pouch's Sort button goes round these: by rarity, by name, by count
const rarityOf = (s: Slot) => INGREDIENTS[s.item]?.rarity ?? 9;
const byName = (a: Slot, b: Slot) => itemName(a.item).localeCompare(itemName(b.item));
const POUCH_SORTS: [Key, (a: Slot, b: Slot) => number][] = [
  ["fantasyUi.sortRarity", (a, b) => rarityOf(a) - rarityOf(b) || byName(a, b)],
  ["fantasyUi.sortName", byName],
  ["fantasyUi.sortCount", (a, b) => b.qty - a.qty || byName(a, b)],
];

export function FantasyBackpack({ height, mobile }: { height: number; mobile?: boolean }) {
  const inventory = useInventory();
  const overPack = useDropOverPack();
  const [filter, setFilter] = useState<BagFilter | "pouch">("all");
  const [sortMode, setSortMode] = useState(0);
  const loose = Object.entries(inventory.overflow).map(([item, count]) => ({ item, count }));
  const rows = Math.ceil(inventory.pack.length / 4);
  const sortY = Math.min(44 + rows * 74 + 6, height - 70);
  const marks = <Marks mobile={mobile} keys={[...BAG_FILTERS.map((f) => f.key), "pouch" as const]} on={filter} onPick={setFilter} label={(key) => t(`fantasyUi.filter.${key}`)} />;
  if (filter === "pouch") {
    const pouch = pouchOf(inventory);
    const [label, compare] = POUCH_SORTS[sortMode];
    return (
      <>
        <div className="fui-panel" style={{ left: 2, top: 0, width: 396, height }} />
        <div className="fui-label" style={{ left: 12, top: 8, width: 340 }}>
          {t("fantasyUi.pouchCount", { used: pouch.filter(Boolean).length, total: pouch.length })}
        </div>
        <div className="fui-baggrid" style={{ left: 46, top: 44 }}>
          <SlotGrid slots={pouch} cols={4} keyOf={(i) => `pouch:${i}`} onMove={() => "place"} skin="fui-slot" title={(i) => t("fantasyUi.pouchCell", { n: i + 1 })} />
        </div>
        <button type="button" className="fui-btn" style={{ left: 106, top: sortY, width: 180, height: 58, fontSize: 16 }} title={t(label)}
          onClick={() => {
            changeInventory((inv) => sortPouch(inv, compare));
            setSortMode((sortMode + 1) % POUCH_SORTS.length);
          }}>
          {t("fantasyUi.sort")}
        </button>
        {marks}
      </>
    );
  }
  return (
    <>
      <div data-drop-pack className={`fui-panel${overPack ? " lit" : ""}`} style={{ left: 2, top: 0, width: 396, height }} />
      <div className="fui-label" style={{ left: 12, top: 8, width: 340 }}>
        {t("fantasyUi.bagCount", { used: usedCells(inventory), total: inventory.pack.length })}
      </div>
      <div className="fui-baggrid" data-drop-pack style={{ left: 46, top: 44 }}>
        <SlotGrid slots={inventory.pack} cols={Math.min(4, PACK_COLS)} keyOf={(i) => locKey(packLoc(i))} onMove={moveInInventory} skin="fui-slot"
          title={(i) => t("inventory.cell", { n: i + 1 })} onSplit={splitInInventory} dimOf={(_, slot) => !!slot && !matchesFilter(filter, slot.item)} />
      </div>
      {loose.length > 0 && <div className="fui-tiny" style={{ left: 20, top: sortY - 30, width: 350 }}>{t("inventory.overflow", { items: stacksText(loose) })}</div>}
      <button type="button" className="fui-btn" style={{ left: 106, top: sortY, width: 180, height: 58, fontSize: 16 }}
        onClick={() => changeInventory((inv) => sortPack(inv, sortRank, itemName))}>
        {t("fantasyUi.sort")}
      </button>
      {marks}
      <QtyPopover />
    </>
  );
}

// a spell's icon (it has its own frame): a click casts, a right click or a long press opens its sheet
function SpellTile({ id, dim, icon, mana, left, tip, x, y, onCast }: { id: string; dim: boolean; icon: string; mana: number; left: number; tip: string; x: number; y: number; onCast: (id: string) => boolean }) {
  const press = usePressInfo(() => setFantasyUiState({ spellSheet: id, spellPinned: true }));
  return (
    <button type="button" className={`fui-spell${dim ? " fui-dim" : ""}`} style={{ left: x, top: y, width: 84, height: 84 }}
      aria-label={tip} onPointerEnter={(e) => e.pointerType === "mouse" && !fantasyUiState().spellPinned && setFantasyUiState({ spellSheet: id })}
      onPointerLeave={() => !fantasyUiState().spellPinned && setFantasyUiState({ spellSheet: null })}
      {...press.handlers} onClick={() => { if (!press.consumed()) onCast(id); }}>
      <img src={fantasyArt(icon)} alt="" />
      {left > 0 && <i className="fui-cool" style={{ width: `${left * 100}%` }} />}
      <span className="fui-tiny fui-spellcost">{mana}</span>
    </button>
  );
}
const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

// the spell book: a page a level (I-VI); a click on a spell casts it (it does not go to a hand), as long as the
// caster has the mana and the component and the spell has cooled down; the page's foot counts the components it uses
function SpellBook({ height, crew, onCast }: { height: number; crew: Crewmate[]; onCast: (id: string) => boolean }) {
  const [page, setPage] = useState(0);
  const cooldowns = useSpellCooldowns();
  const { ws } = useWorkshop();
  const [now, setNow] = useState(() => gameClock.now());
  const cooling = Object.values(cooldowns).some((c) => c.at > now);
  useEffect(() => {
    if (!cooling) return;
    let frame = 0;
    const tick = () => {
      setNow(gameClock.now());
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [cooling]);
  const level = page + 1;
  const spells = KNOWN_SPELLS.map((id) => SPELLS[id]).filter((s) => s && s.level === level);
  const rarity = pageRarity(level);
  const rarityName = t(`fantasyUi.rarity.${rarity}`);
  return (
    <>
      <div className="fui-bookart grimoire" style={{ left: 2, top: 0, width: 398, height }} />
      <div className="fui-heading fui-ink" style={{ left: 70, top: 44, width: 290 }}>{t("fantasyUi.spellPage", { n: ROMAN[page] })}</div>
      {spells.map((s, i) => {
        const caster = crew.find((c) => c.id === s.caster);
        const ingredients = s.ingredient ? countOf(getInventory(), s.ingredient) : undefined;
        const problem = castProblem(s, { caster, components: ws.components, readyAt: spellReadyAt(s.id), now, ingredients });
        const cd = spellCooldown(s.id);
        const left = cd && cd.at > now ? Math.min(1, (cd.at - now) / cd.ms) : 0;
        const component = spellComponent(s);
        const need = component === null ? t("fantasyUi.spellOnlyMana") : t("fantasyUi.spellComponent", { rarity: t(`fantasyUi.rarity.${component}`).toLowerCase() });
        const why = left > 0 ? t("fantasyUi.spellCooling")
          : component === null ? t("fantasyUi.spellUnlimited")
          : t("fantasyUi.spellLeft", { n: caster ? castsLeft(s, caster.en, ws.components, ingredients) : 0 });
        const name = t(`fantasyUi.spell.${s.id}` as Key);
        const tip = `${name}: ${t("fantasyUi.spellMana", { n: s.mana })} · ${need}. ${t(`fantasyUi.spell.${s.id}.desc` as Key)} ${why}`;
        return (
          <SpellTile key={s.id} id={s.id} dim={!!problem && problem !== "cooldown"} icon={s.icon} mana={s.mana} left={left} tip={tip} x={78 + (i % 3) * 95} y={98 + Math.floor(i / 3) * 122} onCast={onCast} />
        );
      })}
      {!spells.length && <div className="fui-note fui-ink" style={{ left: 90, top: 190, width: 250 }}><i>{t("fantasyUi.spellNone", { n: ROMAN[page] })}</i></div>}
      {spells.length > 0 && (
        <>
          <img src={fantasyArt(`item-zsak${rarity}`)} alt="" style={{ position: "absolute", left: 78, top: 406, width: 44, height: 44 }} />
          <div className="fui-label left fui-ink" style={{ left: 130, top: 412, width: 230 }}>{t("fantasyUi.spellFoot", { rarity: rarityName, n: ws.components[rarity] })}</div>
        </>
      )}
      <Marks keys={ROMAN.slice(0, BOOK_PAGES)} on={ROMAN[page]} onPick={(r) => setPage(ROMAN.indexOf(r))} label={(r) => r} />
    </>
  );
}

const JOURNAL_PAGES = ["quests", "done", "memory"] as const;
const MEMORY = ["spells", "components", "pouch"] as const;

// the journal: the open quests, the closed ones, and Balzaali's memory (how things work, to read again)
function Journal({ height }: { height: number }) {
  const [page, setPageRaw] = useState<(typeof JOURNAL_PAGES)[number]>("quests");
  // the memory is a table of contents: its titles, and the one picked opened with its text
  const [entry, setEntry] = useState<(typeof MEMORY)[number] | null>(null);
  const setPage = (p: (typeof JOURNAL_PAGES)[number]) => { setEntry(null); setPageRaw(p); };
  useStoryRevision();
  const quests = storyQuestLog();
  const shown = quests.filter((q) => (page === "done") === (q.state === "done" || q.state === "failed"));
  return (
    <>
      <div className="fui-bookart" style={{ left: 2, top: 0, width: 398, height }} />
      <div className="fui-heading fui-ink" style={{ left: 70, top: 44, width: 290 }}>{t(`fantasyUi.journal.${page}`)}</div>
      <div className="fui-journal fui-ink" style={{ left: 70, top: 100, width: 290, height: height - 140 }}>
        {page === "memory" ? (entry ? (
          <section><button type="button" className="fui-memlink" onClick={() => setEntry(null)}>{t("fantasyUi.journal.back")}</button>
            <h4>{t(`fantasyUi.journal.mem.${entry}` as Key)}</h4><p>{t(`fantasyUi.journal.mem.${entry}.text` as Key)}</p></section>
        ) : MEMORY.map((m) => (
          <section key={m}><button type="button" className="fui-memlink" onClick={() => setEntry(m)}><h4>{t(`fantasyUi.journal.mem.${m}` as Key)}</h4></button></section>
        ))) : shown.length ? shown.map((q) => (
          <section key={q.id}><h4>{q.title}</h4><p>{q.goal}</p><small>{t(`fantasyUi.journal.state.${q.state}` as Key)}</small></section>
        )) : <p><i>{t(page === "done" ? "fantasyUi.journal.noDone" : "fantasyUi.journal.noQuests")}</i></p>}
      </div>
      <Marks keys={JOURNAL_PAGES} on={page} onPick={setPage} label={(k) => t(`fantasyUi.journal.${k}`)} />
    </>
  );
}

export function FantasyBook({ mode, height, mobile, crew, onCast }: { mode: BookMode; height: number; mobile?: boolean; crew: Crewmate[]; onCast: (id: string) => boolean }) {
  if (mode === "bag") return <FantasyBackpack height={height} mobile={mobile} />;
  if (mode === "spells") return <SpellBook height={height} crew={crew} onCast={onCast} />;
  // (the workshop has a taller box of its own: FantasyWorkshop.tsx)
  if (mode === "workshop") return null;
  return <Journal height={height} />;
}
