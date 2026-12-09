// The item and spell tooltips: what a thing is - its picture, name and lines - on a parchment, over the 3D view's
// lower middle (the view keeps running). It follows the pointer's hover over an item or a spell, a right click or a
// long press pins it; a pinned one closes with a click anywhere. It has no buttons and takes no clicks.
import { useEffect, type ReactNode } from "react";
import { t, type Key } from "../../i18n";
import { getMeta } from "../../game/meta";
import { INGREDIENTS } from "../../game/ingredients";
import { itemInfo } from "../../game/itemInfo";
import { useInventory } from "../../game/inventoryStore";
import { SPELLS, spellComponent } from "../../game/spells";
import { ItemIcon, infoTexts, slotOfKey } from "../InventorySlots";
import { clearInfo, pinnedSlot, useDragging, useInfoSlot } from "../slotDrag";
import { fantasyArt } from "./fantasyArt";
import { setFantasyUiState, useFantasyUiState } from "./fantasyUiState";
import type { Rect } from "./fantasyLayout";

const W = 540, H = 300;

function Parchment({ view, name, icon, lines }: { view: Rect; name: string; icon: ReactNode; lines: ReactNode[] }) {
  return (
    <div className="fui-itemsheet fui-parchment" role="tooltip" aria-label={name}
      style={{ left: view.x + (view.w - W) / 2, top: view.y + view.h - H - 16, width: W, height: H, backgroundImage: `url(${fantasyArt("s6-00")})` }}>
      <div className="fui-parchicon">{icon}</div>
      <div className="fui-parchtitle">{name}</div>
      <ul className="fui-parchlines">{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
    </div>
  );
}

// a spell's tooltip: its picture, name and lines (what it does, cost, component, recharge)
function SpellTip({ id, view }: { id: string; view: Rect }) {
  const spell = SPELLS[id];
  if (!spell) return null;
  const component = spellComponent(spell);
  return (
    <Parchment view={view} name={t(`fantasyUi.spell.${id}` as Key)} icon={<img src={fantasyArt(spell.icon)} alt="" />}
      lines={[
        t(`fantasyUi.spell.${id}.desc` as Key),
        `${t("fantasyUi.spellMana", { n: spell.mana })} · ${component === null ? t("fantasyUi.spellOnlyMana") : t("fantasyUi.spellComponent", { rarity: t(`fantasyUi.rarity.${component}`).toLowerCase() })}`,
        t("fantasyUi.sheet.recharge", { s: (spell.cooldownMs / 1000).toFixed(1) }),
      ]} />
  );
}

function ItemTip({ view }: { view: Rect }) {
  const inventory = useInventory();
  const key = useInfoSlot();
  const dragging = useDragging();
  const slot = key && !dragging ? slotOfKey(inventory, key) : null;
  if (!key || !slot) return null;
  const info = itemInfo(slot.item, infoTexts, slot.uid, getMeta().weapons);
  const ingredient = INGREDIENTS[slot.item];
  return (
    <Parchment view={view} name={`${info.name}${slot.qty > 1 ? ` ×${slot.qty}` : ""}`} icon={<ItemIcon item={slot.item} uid={slot.uid} />}
      lines={[...info.lines, ...(ingredient ? [t("fantasyUi.ingredient", { rarity: t(`fantasyUi.rarity.${ingredient.rarity}`), per: ingredient.per, max: ingredient.max })] : [])]} />
  );
}

export function FantasyItemSheet({ view }: { view: Rect }) {
  const { spellSheet, spellPinned } = useFantasyUiState();
  useInfoSlot();
  const pinned = spellPinned || pinnedSlot() !== null;
  // a pinned tooltip closes with a click anywhere (not the press that opened it)
  useEffect(() => {
    if (!pinned) return;
    let armed = false;
    const arm = window.setTimeout(() => { armed = true; }, 150);
    const close = () => {
      if (!armed) return;
      clearInfo();
      setFantasyUiState({ spellSheet: null, spellPinned: false });
    };
    window.addEventListener("pointerdown", close, true);
    return () => {
      window.clearTimeout(arm);
      window.removeEventListener("pointerdown", close, true);
    };
  }, [pinned]);
  return spellSheet ? <SpellTip id={spellSheet} view={view} /> : <ItemTip view={view} />;
}
