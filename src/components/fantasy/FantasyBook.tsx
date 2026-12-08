// The fantasy screen's left column under the map: what the mode buttons choose - the spell book, the
// journal, the backpack (the party's inventory, see game/inventory.ts) or the workshop. Coordinates are
// the book box's own (the mockup's minus the map above it, concept/ui-review/mockup/mockup.js).
import { useState } from "react";
import { t, type Key } from "../../i18n";
import { PACK_COLS, locKey, packLoc, pouchOf, sortPack, sortPouch, usedCells, type Slot } from "../../game/inventory";
import { INGREDIENTS } from "../../game/ingredients";
import { changeInventory, useInventory } from "../../game/inventoryStore";
import { itemName } from "../../game/itemRules";
import { stacksText } from "../../game/items";
import { QtyPopover, SlotGrid, moveInInventory, splitInInventory } from "../InventorySlots";
import { useDropOverPack } from "../slotDrag";
import { BAG_FILTERS, itemFrameKind, matchesFilter, type BagFilter } from "./itemFrameKind";
import { fantasyArt } from "./fantasyArt";
import type { BookMode } from "./fantasyUiState";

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

function Bag({ height, mobile }: { height: number; mobile?: boolean }) {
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

export function FantasyBook({ mode, height, mobile }: { mode: BookMode; height: number; mobile?: boolean }) {
  if (mode === "bag") return <Bag height={height} mobile={mobile} />;
  if (mode === "workshop") {
    return (
      <>
        <div className="fui-panel" style={{ left: 2, top: 0, width: 396, height }} />
        <div className="fui-heading" style={{ left: 40, top: 44, width: 320 }}>{t("fantasyUi.mode.workshop")}</div>
        <div className="fui-note" style={{ left: 40, top: 100, width: 320 }}>{t("fantasyUi.noWorkshop")}</div>
      </>
    );
  }
  return (
    <>
      <div className={`fui-bookart${mode === "spells" ? " grimoire" : ""}`} style={{ left: 2, top: 0, width: 398, height }} />
      <div className="fui-heading fui-ink" style={{ left: 70, top: 44, width: 290 }}>{t(`fantasyUi.mode.${mode}`)}</div>
      <div className="fui-note fui-ink" style={{ left: 90, top: 150, width: 250 }}>
        <i>{t(mode === "spells" ? "fantasyUi.noSpells" : "fantasyUi.noJournal")}</i>
      </div>
    </>
  );
}
