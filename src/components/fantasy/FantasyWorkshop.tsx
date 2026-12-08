// The workshop (variant A: three mortars - concept/ui-review/mockup/mockup.js threeMortars/workshopFoot): on top
// the three mortars - each its finished components, Craft, its four places and its units - and under them the
// pouch. A click on a pouch place picks it (Into the mortar: one portion), Everything puts all that fits in;
// a click on what lies in a mortar takes it back. Coordinates are the box's own (the mockup's minus 64).
import { useState } from "react";
import { t, type Key } from "../../i18n";
import { pouchOf, sortPouch, type Slot } from "../../game/inventory";
import { changeInventory, useInventory } from "../../game/inventoryStore";
import { INGREDIENTS } from "../../game/ingredients";
import { itemName } from "../../game/itemRules";
import { MORTAR_SLOTS, NEED, RARITIES, unitsOf, type Rarity } from "../../game/workshop";
import { craftComponent, loadAll, loadMortar, mortarTier, unloadMortar, useWorkshop } from "../../game/workshopStore";
import { ItemIcon } from "../InventorySlots";
import { fantasyArt } from "./fantasyArt";

const COLS = [12, 134, 256];
const byRarity = (a: Slot, b: Slot) => (INGREDIENTS[a.item]?.rarity ?? 9) - (INGREDIENTS[b.item]?.rarity ?? 9) || itemName(a.item).localeCompare(itemName(b.item));

function Stack({ slot, x, y, size, title, on, dim, onClick }: { slot: Slot | null; x: number; y: number; size: number; title: string; on?: boolean; dim?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className={`fui-slot${slot ? " fk-5" : ""}${on ? " fui-slot-picked" : ""}${dim ? " fui-dim" : ""}`} title={title} aria-label={title}
      style={{ position: "absolute", left: x, top: y, width: size, height: size }} onClick={onClick} disabled={!onClick}>
      {slot && <ItemIcon item={slot.item} />}
      {slot && <span className="fui-count">{slot.qty}</span>}
    </button>
  );
}

export function FantasyWorkshop({ height }: { height: number }) {
  const inventory = useInventory();
  const { ws, shopMortars } = useWorkshop();
  const tier = mortarTier();
  const [pick, setPick] = useState<number | null>(null);
  const [notice, setNotice] = useState<Key | null>(null);
  const pouch = pouchOf(inventory);
  const say = (failure: string | null) => setNotice(failure ? (`fantasyUi.workshopFail.${failure}` as Key) : null);
  const picked = pick !== null ? pouch[pick] : null;
  const footY = 354;
  const by = footY + 28 + 4 * 60 + 6;
  return (
    <>
      <div className="fui-panel" style={{ left: 2, top: 0, width: 396, height }} />
      {RARITIES.map((rarity: Rarity, k) => {
        const x = COLS[k], locked = rarity > tier, load = ws.loads[rarity], have = unitsOf(load), ok = !locked && have >= NEED[rarity];
        return (
          <div key={rarity} className="fui-in" style={{ left: 0, top: 0 }}>
            <div className="fui-label" style={{ left: x - 2, top: 10, width: 120 }}>{t(`fantasyUi.rarity.${rarity}`)}</div>
            <div className="fui-slot" style={{ left: x + 14, top: 36, width: 90, height: 90 }} title={t("fantasyUi.component", { rarity: t(`fantasyUi.rarity.${rarity}`), n: NEED[rarity] })}>
              <img src={fantasyArt(`item-zsak${rarity}`)} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
              <span className="fui-count">{ws.components[rarity]}</span>
            </div>
            <button type="button" className={`fui-btn${ok ? " on" : " off"}`} style={{ left: x + 2, top: 130, width: 114, height: 46, fontSize: 16 }}
              disabled={!ok} onClick={() => say(craftComponent(rarity))}>
              {t(locked ? "fantasyUi.locked" : "fantasyUi.craft")}
            </button>
            {Array.from({ length: MORTAR_SLOTS }, (_, i) => {
              const s = locked ? null : (load[i] ?? null);
              return (
                <Stack key={i} slot={s} x={x + 1 + (i % 2) * 58} y={182 + Math.floor(i / 2) * 58} size={56} dim={locked}
                  title={s ? t("fantasyUi.inMortar", { name: itemName(s.item), n: s.qty }) : t("fantasyUi.mortarPlace")}
                  onClick={s ? () => say(unloadMortar(rarity, i)) : undefined} />
              );
            })}
            <div className="fui-label" style={{ left: x - 2, top: 302, width: 120, lineHeight: 1.1 }}>
              {locked ? t("fantasyUi.noMortar") : t("fantasyUi.units", { have, need: NEED[rarity] })}
              <br />
              <small>{locked ? "" : have >= NEED[rarity] ? t("fantasyUi.canCraft") : t("fantasyUi.missingUnits", { n: NEED[rarity] - have })}</small>
            </div>
          </div>
        );
      })}
      <div className="fui-label" style={{ left: 12, top: footY, width: 360 }}>{t("fantasyUi.pouchCount", { used: pouch.filter(Boolean).length, total: pouch.length })}</div>
      {pouch.map((s, i) => (
        <Stack key={i} slot={s} x={14 + (i % 6) * 60} y={footY + 28 + Math.floor(i / 6) * 60} size={58} on={pick === i}
          dim={!!s && (INGREDIENTS[s.item]?.rarity ?? 9) > tier}
          title={s ? `${itemName(s.item)} ×${s.qty}` : t("fantasyUi.pouchCell", { n: i + 1 })}
          onClick={s ? () => setPick(pick === i ? null : i) : undefined} />
      ))}
      <button type="button" className={`fui-btn${picked ? " on" : " off"}`} style={{ left: 14, top: by, width: 116, height: 44, fontSize: 15 }} disabled={!picked}
        onClick={() => {
          if (pick === null) return;
          say(loadMortar(pick, false));
          if (!pouchOf(inventory)[pick] || pouchOf(inventory)[pick]!.qty <= (INGREDIENTS[picked!.item]?.per ?? 1)) setPick(null);
        }}>
        {t("fantasyUi.toMortar")}
      </button>
      <button type="button" className="fui-btn" style={{ left: 134, top: by, width: 116, height: 44, fontSize: 15 }} onClick={() => { say(loadAll()); setPick(null); }}>
        {t("fantasyUi.loadAll")}
      </button>
      <button type="button" className="fui-btn" style={{ left: 254, top: by, width: 118, height: 44, fontSize: 15 }}
        onClick={() => { changeInventory((inv) => sortPouch(inv, byRarity)); setPick(null); }}>
        {t("fantasyUi.sort")}
      </button>
      <div className="fui-label" style={{ left: 12, top: by + 54, width: 360, whiteSpace: "normal", lineHeight: 1.2 }}>
        {notice ? <span className="fui-warn">{t(notice)}</span> : shopMortars ? t("fantasyUi.alchemistMortars") : <>{t("fantasyUi.noShopHere")}<br /><small>{t("fantasyUi.ownMortarOnly")}</small></>}
      </div>
      {tier === 0 && (
        <div className="fui-note fui-locked" style={{ left: 30, top: 120, width: 340 }}>{t("fantasyUi.noWorkshop")}</div>
      )}
    </>
  );
}
