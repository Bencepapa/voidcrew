// The item and spell tooltips: what a thing is - its picture, name and lines - on a parchment, over the 3D view's
// lower middle (the view keeps running). It follows the pointer's hover over an item or a spell, a right click or a
// long press pins it; a pinned one closes with a click anywhere. It has no buttons and takes no clicks.
import { useEffect, useState, type ReactNode } from "react";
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
import { LEFT_W, RIGHT_W, type FantasyLayout } from "./fantasyLayout";

const W = 400, H = 230;
// a hovered tooltip shows after this long (a right click or a long press pins it at once)
const HOVER_MS = 1500;

// where the pointer last was (screen pixels)
const pointer = { x: 0, y: 0 };
if (typeof window !== "undefined") window.addEventListener("pointermove", (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, true);

// The tooltip covers the panel the pointer is in, never the 3D view: its lower part (the left column: the bag's
// bottom and the mode buttons; the right column: the log), or the upper part when the pointer is down there itself.
function place(l: FantasyLayout, at: { x: number; y: number }): { left: number; top: number } {
  const x = at.x / l.scale, y = at.y / l.scale;
  const rightX = l.stageW - RIGHT_W;
  const inLeft = x < LEFT_W, inRight = x >= rightX;
  const col = inLeft ? 0 : inRight ? rightX : rightX; // (anywhere else: the right column)
  const w = inLeft ? LEFT_W : RIGHT_W;
  const bottom = inLeft ? l.stageH - l.modeButtons.h - H - 8 : l.stageH - H - 16;
  const top = inLeft ? l.map.y + 8 : 12;
  return { left: col + (w - W) / 2, top: y > bottom - 20 && (inLeft || inRight) ? top : bottom };
}

function Parchment({ at, name, icon, lines }: { at: { left: number; top: number }; name: string; icon: ReactNode; lines: ReactNode[] }) {
  return (
    <div className="fui-itemsheet fui-parchment" role="tooltip" aria-label={name}
      style={{ left: at.left, top: at.top, width: W, height: H, backgroundImage: `url(${fantasyArt("s6-00")})` }}>
      <div className="fui-parchicon">{icon}</div>
      <div className="fui-parchtitle">{name}</div>
      <ul className="fui-parchlines">{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
    </div>
  );
}

// a spell's tooltip: its picture, name and lines (what it does, cost, component, recharge)
function SpellTip({ id, at }: { id: string; at: { left: number; top: number } }) {
  const spell = SPELLS[id];
  if (!spell) return null;
  const component = spellComponent(spell);
  return (
    <Parchment at={at} name={t(`fantasyUi.spell.${id}` as Key)} icon={<img src={fantasyArt(spell.icon)} alt="" />}
      lines={[
        t(`fantasyUi.spell.${id}.desc` as Key),
        `${t("fantasyUi.spellMana", { n: spell.mana })} · ${component === null ? t("fantasyUi.spellOnlyMana") : t("fantasyUi.spellComponent", { rarity: t(`fantasyUi.rarity.${component}`).toLowerCase() })}`,
        t("fantasyUi.sheet.recharge", { s: (spell.cooldownMs / 1000).toFixed(1) }),
      ]} />
  );
}

function ItemTip({ at }: { at: { left: number; top: number } }) {
  const inventory = useInventory();
  const key = useInfoSlot();
  const dragging = useDragging();
  const slot = key && !dragging ? slotOfKey(inventory, key) : null;
  // an empty worn-armour box: which place it is
  const gear = key && !dragging && !slot ? /^hand:gear:(\w+):/.exec(key)?.[1] : undefined;
  if (gear) return <Parchment at={at} name={t(`fantasyUi.gear.${gear}` as Key)} icon={null} lines={[t("fantasyUi.emptyPlace")]} />;
  if (!key || !slot) return null;
  const info = itemInfo(slot.item, infoTexts, slot.uid, getMeta().weapons);
  const ingredient = INGREDIENTS[slot.item];
  return (
    <Parchment at={at} name={`${info.name}${slot.qty > 1 ? ` ×${slot.qty}` : ""}`} icon={<ItemIcon item={slot.item} uid={slot.uid} />}
      lines={[...info.lines, ...(ingredient ? [t("fantasyUi.ingredient", { rarity: t(`fantasyUi.rarity.${ingredient.rarity}`), per: ingredient.per, max: ingredient.max })] : [])]} />
  );
}

export function FantasyItemSheet({ layout }: { layout: FantasyLayout }) {
  const { spellSheet, spellPinned } = useFantasyUiState();
  const infoKey = useInfoSlot();
  const pinned = spellPinned || pinnedSlot() !== null;
  const target = spellSheet ?? infoKey;
  // the pointer's place once the hover has lasted (a pinned one: at once)
  const [shown, setShown] = useState<{ target: string; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!target) { setShown(null); return; }
    if (pinned) { setShown({ target, x: pointer.x, y: pointer.y }); return; }
    setShown(null);
    const timer = window.setTimeout(() => setShown({ target, x: pointer.x, y: pointer.y }), HOVER_MS);
    return () => window.clearTimeout(timer);
  }, [target, pinned]);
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
  if (!shown || shown.target !== target) return null;
  const at = place(layout, shown);
  return spellSheet ? <SpellTip id={spellSheet} at={at} /> : <ItemTip at={at} />;
}
