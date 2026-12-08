// The item sheet: what a clicked item (a backpack cell, a hand) is - its picture, name and lines - with
// Drop (onto the floor) and Close. It sits over the 3D view's lower middle, the view keeps running.
import { t } from "../../i18n";
import { getMeta } from "../../game/meta";
import { INGREDIENTS } from "../../game/ingredients";
import { itemInfo } from "../../game/itemInfo";
import { useInventory } from "../../game/inventoryStore";
import { ItemIcon, infoTexts, slotOfKey } from "../InventorySlots";
import { clearInfo, dropSlotAsking, usePinnedSlot } from "../slotDrag";
import type { Rect } from "./fantasyLayout";

export function FantasyItemSheet({ view }: { view: Rect }) {
  const inventory = useInventory();
  const key = usePinnedSlot();
  const slot = key ? slotOfKey(inventory, key) : null;
  if (!key || !slot) return null;
  const info = itemInfo(slot.item, infoTexts, slot.uid, getMeta().weapons);
  const ingredient = INGREDIENTS[slot.item];
  // (the pouch's things are not dropped: they are only ground in a mortar or sold)
  const inPouch = key.startsWith("pouch:");
  const w = 560, h = 330;
  return (
    <div className="fui-panel fui-itemsheet" role="dialog" aria-label={info.name}
      style={{ left: view.x + (view.w - w) / 2, top: view.y + view.h - h - 24, width: w, height: h }}>
      <div className="fui-in" style={{ left: -20, top: -20 }}>
        <div className="fui-slot" style={{ left: 22, top: 22, width: 120, height: 120 }}>
          <ItemIcon item={slot.item} uid={slot.uid} />
        </div>
        <div className="fui-title left" style={{ left: 160, top: 26, width: 360, fontSize: 28 }}>
          {info.name}{slot.qty > 1 ? ` ×${slot.qty}` : ""}
        </div>
        <ul className="fui-text" style={{ left: 160, top: 74, width: 370, height: 150, overflowY: "auto", margin: 0, paddingLeft: 18 }}>
          {info.lines.map((line, i) => <li key={i}>{line}</li>)}
          {ingredient && <li>{t("fantasyUi.ingredient", { rarity: t(`fantasyUi.rarity.${ingredient.rarity}`), per: ingredient.per, max: ingredient.max })}</li>}
        </ul>
        {!inPouch && <button type="button" className="fui-btn" style={{ left: 160, top: 240, width: 170, height: 58, fontSize: 16 }} title={t("inventory.dropTitle")}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            dropSlotAsking(key, slot.qty, { x: r.left + r.width / 2, y: r.top });
          }}>
          {t("inventory.drop")}
        </button>}
        <button type="button" className="fui-btn" style={{ left: 350, top: 240, width: 170, height: 58, fontSize: 16 }} onClick={clearInfo}>
          {t("dialog.close")}
        </button>
      </div>
    </div>
  );
}
