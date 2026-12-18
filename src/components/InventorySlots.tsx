import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { GEAR_SLOTS } from "../game/items";
import { gearCrew, LEFT, RIGHT, halfOf, handLoc, handView, handsOf, locKey, parseLoc, pouchOf, quickCrew, slotAt, type HandIndex, type Inventory, type Slot } from "../game/inventory";
import { INGREDIENTS } from "../game/ingredients";
import { itemInfo, type Texts } from "../game/itemInfo";
import { ITEM_ART } from "../game/itemArt";
import { itemName, itemRules, itemValue, weaponTypeOfItem } from "../game/itemRules";
import { itemFrameKind } from "./fantasy/itemFrameKind";
import { ITEM_TYPES } from "../game/items";
import { WEAPON_TYPES } from "../game/weapons";
import { moveItem, splitItem, useInventory } from "../game/inventoryStore";
import { getMeta } from "../game/meta";
import { hasKey, t, type Key } from "../i18n";
import { pickupTexture, sharedImage, useSharedImages } from "../render/sharedImages";
import { activateSlot, askQty, beginDrag, cancelQty, confirmQty, hoverSlot, inspectSlot, justDragged, pinSlot, useDrag, useDragging, useQtyAsk, useSlotStatus, type MoveFn } from "./slotDrag";

// The building blocks of the inventory screens (a shop's later): a slot that
// shows an item and takes drags and clicks, a grid of them, a crewmate's two
// hand boxes. They take the keys and the move function from their parents
// (a slot's key is its `data-slot`, see slotDrag.ts); nothing here is
// specific to the backpack.

// the backpack's and the hands' own move: see moveItem
export const moveInInventory: MoveFn = (from, to, qty) => {
  if (mover) return mover(from, to, qty);
  const result = moveItem(from, to, qty);
  return result.ok ? null : result.reason;
};

// ctrl+click, after choosing how many: that many into the first free cell
export const splitInInventory = (from: string, qty: number): string | null => {
  const result = splitItem(from, qty);
  return result.ok ? null : result.reason;
};

// A window that takes over the moves while it is open (the shop: the party's
// dock hand boxes, which are always there, must be able to sell to it).
let mover: MoveFn | null = null;
export function setMover(fn: MoveFn | null) {
  mover = fn;
}

const SIZES = {
  // the crew panel's hand boxes
  sm: "h-7 w-7 text-[9px]",
  md: "h-10 w-10 text-[10px]",
  lg: "h-11 w-11 text-[11px]",
};
export type SlotSize = keyof typeof SIZES;

// "Pulse rifle" -> "PR"
const shortName = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

// An item's picture: its pickup image, or (a weapon, or no image) a short name.
export function ItemIcon({ item, uid, className = "" }: { item: string; uid?: number; className?: string }) {
  useSharedImages();
  // (a picture of its own for the backpack, set in the Asset Manager)
  const own = sharedImage(item)?.pickup?.icon;
  // (the item whose picture failed to load)
  const [broken, setBroken] = useState<string | null>(null);
  const weapon = weaponTypeOfItem(item);
  const level = weapon !== null ? (getMeta().weapons.find((w) => w.id === uid)?.level ?? 0) : 0;
  const weaponIcon = weapon !== null ? WEAPON_TYPES[weapon]?.icon : (INGREDIENTS[item] ? `fantasy-ui/${INGREDIENTS[item].icon}.webp` : ITEM_ART[item] ? `fantasy-ui/${ITEM_ART[item]}.webp` : undefined);
  if (own) return <img src={own} alt="" draggable={false} className={`h-full w-full object-contain p-0.5 ${className}`} />;
  if (weaponIcon && broken !== item) {
    return (
      <span className={`relative flex h-full w-full items-center justify-center ${className}`}>
        <img src={`${import.meta.env.BASE_URL}${weaponIcon}`} alt="" draggable={false} onError={() => setBroken(item)} className="h-full w-full object-contain p-0.5" />
        {level > 0 && <span className="absolute bottom-0 right-0 text-[9px] font-bold leading-none text-emerald-300">+{level}</span>}
      </span>
    );
  }
  if (weapon === null && ITEM_TYPES[item] && broken !== item) {
    return (
      <img
        src={pickupTexture(item).diffuse}
        alt=""
        draggable={false}
        onError={() => setBroken(item)}
        className={`h-full w-full object-contain p-0.5 [image-rendering:pixelated] ${className}`}
      />
    );
  }
  return (
    <span className={`flex h-full w-full items-center justify-center font-bold leading-none ${weapon !== null ? "text-amber-200" : "text-neutral-300"} ${className}`}>
      {shortName(itemName(item))}
      {level > 0 && <span className="text-emerald-300">+{level}</span>}
    </span>
  );
}

const ring: Record<string, string> = {
  idle: "border-neutral-600",
  source: "border-neutral-500 opacity-40",
  over: "border-emerald-400 bg-emerald-900/40",
  picked: "border-amber-300 bg-amber-900/30",
};

// One place for an item: a cell, a hand. Drag its item away, drop another on
// it; a click uses it (`onUse`) or shows what it is; Enter and Space pick up
// and put down (the keyboard's way). `ghost`: the two-handed item the
// other hand holds, shown dimmed (it can be dragged from here too).
export function SlotBox({
  slotKey,
  slot,
  ghost = null,
  onMove,
  size = "md",
  label,
  title,
  tabIndex,
  tip,
  badge,
  onQuick,
  onUse,
  onSplit,
  maxQtyOf,
  skin,
}: {
  // another look (the fantasy screen's framed slot, see components/fantasy/fantasy.css): this class and
  // `<skin>-<status>` replace the box's own size, border and background
  skin?: string;
  slotKey: string;
  slot: Slot | null;
  ghost?: Slot | null;
  // ctrl+click on a stack, after choosing how many: the split (or a deal's quantity)
  onSplit?: (slotKey: string, qty: number) => string | null;
  // the most that can be chosen (a shop's unlimited stock), else the stack's quantity
  maxQtyOf?: number;
  // a click uses what the box holds (the dock's hand boxes): true when it did
  // something; false leaves the click to show the item's description
  onUse?: (slotKey: string) => boolean;
  onMove: MoveFn;
  size?: SlotSize;
  // a letter in the corner (L, R), or - on an item - a short text (a shop's price)
  label?: string;
  // what it is, when it holds nothing
  title: string;
  tabIndex?: number;
  // more for the tooltip (a shop's price)
  tip?: string;
  // the corner's count, instead of the quantity (a shop's "unlimited")
  badge?: string;
  // shift+click, double click and shift+Enter: the quick move (a shop's buy and sell)
  onQuick?: (slotKey: string) => void;
}) {
  const status = useSlotStatus(slotKey);
  const dragging = useDragging();
  const shown = slot ?? ghost;
  // a right click or a long press describes the item (pins its sheet) instead of using it
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);
  const endHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };
  const maxQty = maxQtyOf ?? shown?.qty ?? 1;
  const text = shown
    ? [
        shown.qty > 1 ? t("inventory.itemTip", { name: itemName(shown.item), qty: shown.qty }) : itemName(shown.item),
        itemRules.twoHanded(shown.item) ? t("inventory.twoHanded") : "",
        itemValue(shown.item) ? t("inventory.valueTip", { n: itemValue(shown.item) }) : "",
        tip ?? "",
      ]
        .filter(Boolean)
        .join(", ")
    : `${title} (${t("inventory.empty")})`;
  return (
    <button
      type="button"
      data-slot={slotKey}
      aria-label={shown ? `${title}: ${text}` : text}
      tabIndex={tabIndex}
      onPointerDown={shown ? (e) => {
        beginDrag(e, slotKey, shown, onMove, maxQty);
        if (e.button !== 0) return;
        held.current = false;
        endHold();
        hold.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { held.current = true; hold.current = null; pinSlot(slotKey); }, 500) };
      } : undefined}
      onPointerMove={(e) => { const h = hold.current; if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) endHold(); }}
      onPointerUp={endHold}
      onPointerCancel={endHold}
      onContextMenu={(e) => { e.preventDefault(); if (shown) pinSlot(slotKey); }}
      onClick={(e) => {
        if (justDragged()) return;
        if (held.current) { held.current = false; return; }
        // ctrl+click on a stack: choose how many (a split, or a deal's quantity)
        if (onSplit && slot && maxQty > 1 && (e.ctrlKey || e.metaKey)) {
          askQty({ x: e.clientX, y: e.clientY, max: maxQty, apply: (n) => onSplit(slotKey, n) });
          return;
        }
        if (onQuick && shown && e.shiftKey) {
          onQuick(slotKey);
          return;
        }
        // (Enter and Space click a button with no pointer: that is the
        // keyboard's pick up and put down; the mouse and touch only use or
        // describe - moving them is dragging)
        if (e.detail === 0 && !onUse) {
          activateSlot(slotKey, !!shown, onMove);
          inspectSlot(shown ? slotKey : null);
          return;
        }
        if (!shown) return;
        if (onUse?.(slotKey)) return;
        pinSlot(slotKey);
      }}
      onDoubleClick={onQuick && shown ? () => onQuick(slotKey) : undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && (shown || slotKey.startsWith("hand:gear:")) && hoverSlot(slotKey)}
      onPointerLeave={() => hoverSlot(null)}
      onFocus={() => shown && hoverSlot(slotKey)}
      onBlur={() => hoverSlot(null)}
      className={`relative shrink-0 select-none outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${skin ? `${skin} ${skin}-${status}${shown ? ` fk-${itemFrameKind(shown.item)}` : ""}` : `rounded-sm border bg-black/50 ${SIZES[size]} ${ring[status]}`} ${shown ? `touch-none ${dragging ? "cursor-grabbing" : "cursor-pointer"}` : ""}`}
    >
      {shown && (
        <span className={`block h-full w-full ${slot ? "" : "opacity-35"}`}>
          <ItemIcon item={shown.item} uid={shown.uid} />
        </span>
      )}
      {slot && (badge || slot.qty > 1) && <span className="absolute bottom-0 right-0.5 text-[9px] font-bold leading-none text-neutral-100 [text-shadow:0_0_2px_#000]">{badge ?? slot.qty}</span>}
      {shown && itemRules.twoHanded(shown.item) && (
        <span className="absolute left-0.5 top-0 text-[8px] leading-none text-amber-300/80">{t("inventory.twoHandedShort")}</span>
      )}
      {label && !shown && <span className="absolute inset-0 flex items-center justify-center text-neutral-600">{label}</span>}
      {label && shown && <span className="absolute bottom-0 left-0.5 text-[8px] leading-none text-neutral-300 [text-shadow:0_0_2px_#000]">{label}</span>}
    </button>
  );
}

// a grid of cells: `keyOf(i)` names each place for the drag ("pack:3")
export function SlotGrid({
  slots,
  cols,
  keyOf,
  onMove,
  size = "md",
  title,
  labelOf,
  tipOf,
  badgeOf,
  onQuick,
  onSplit,
  maxQtyOf,
  skin,
  dimOf,
}: {
  skin?: string;
  // cells shown faded (a filter that does not match them)
  dimOf?: (index: number, slot: Slot | null) => boolean;
  slots: readonly (Slot | null)[];
  onSplit?: (slotKey: string, qty: number) => string | null;
  maxQtyOf?: (index: number, slot: Slot) => number | undefined;
  cols: number;
  keyOf: (index: number) => string;
  onMove: MoveFn;
  size?: SlotSize;
  title: (index: number) => string;
  // per cell, for SlotBox's label, tip and badge (a shop's prices)
  labelOf?: (index: number, slot: Slot) => string | undefined;
  tipOf?: (index: number, slot: Slot) => string | undefined;
  badgeOf?: (index: number, slot: Slot) => string | undefined;
  onQuick?: (slotKey: string) => void;
}) {
  return (
    <div className="grid w-fit gap-1" style={{ gridTemplateColumns: `repeat(${cols}, max-content)` }}>
      {slots.map((slot, i) => (
        <SlotBox
          key={i}
          skin={skin && dimOf?.(i, slot) ? `fui-dim ${skin}` : skin}
          slotKey={keyOf(i)}
          slot={slot}
          onMove={onMove}
          size={size}
          title={title(i)}
          label={slot ? labelOf?.(i, slot) : undefined}
          tip={slot ? tipOf?.(i, slot) : undefined}
          badge={slot ? badgeOf?.(i, slot) : undefined}
          onQuick={onQuick}
          onSplit={onSplit}
          maxQtyOf={slot ? maxQtyOf?.(i, slot) : undefined}
        />
      ))}
    </div>
  );
}

// The quantity chooser (see askQty in slotDrag.ts): a number with - and +,
// starting at half the stack; Enter or OK does it, Esc or Cancel doesn't.
export function QtyPopover() {
  const ask = useQtyAsk();
  if (!ask) return null;
  return <QtyBox key={`${ask.x}:${ask.y}:${ask.max}`} ask={ask} />;
}
function QtyBox({ ask }: { ask: NonNullable<ReturnType<typeof useQtyAsk>> }) {
  const [n, setN] = useState(halfOf(ask.max));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const clamp = (v: number) => Math.max(1, Math.min(ask.max, Number.isFinite(v) ? Math.floor(v) : 1));
  const left = Math.max(4, Math.min(ask.x - 80, window.innerWidth - 200));
  const top = Math.max(4, Math.min(ask.y - 70, window.innerHeight - 110));
  // (into the page itself: inside the fantasy screen`s zoomed layer a fixed box is shrunk and shifted)
  return createPortal(
    <div
      data-qty=""
      role="dialog"
      aria-label={t("inventory.qty.title")}
      className="pointer-events-auto fixed z-[220] flex flex-col gap-1 rounded border border-amber-300 bg-neutral-950 p-2 font-mono text-[15px] text-neutral-200 shadow-xl"
      style={{ left, top }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="text-neutral-400">{t("inventory.qty.title")}</div>
      <div className="flex items-center gap-1">
        <button type="button" className="h-8 w-8 rounded-sm border border-neutral-600 hover:bg-neutral-800" aria-label="-" onClick={() => setN((v) => clamp(v - 1))}>
          -
        </button>
        <input
          ref={input}
          type="number"
          min={1}
          max={ask.max}
          value={n}
          aria-label={t("inventory.qty.title")}
          className="h-8 w-16 rounded-sm border border-neutral-600 bg-black/60 px-1 text-center"
          onChange={(e) => setN(clamp(Number(e.target.value)))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              confirmQty(n);
            }
          }}
        />
        <button type="button" className="h-8 w-8 rounded-sm border border-neutral-600 hover:bg-neutral-800" aria-label="+" onClick={() => setN((v) => clamp(v + 1))}>
          +
        </button>
        <span className="text-neutral-500">/ {ask.max}</span>
      </div>
      <div className="flex gap-1">
        <button type="button" className="flex-1 rounded-sm border border-emerald-600 px-1 py-0.5 text-emerald-200 hover:bg-emerald-900/40" onClick={() => confirmQty(n)}>
          {t("inventory.qty.ok")}
        </button>
        <button type="button" className="flex-1 rounded-sm border border-neutral-600 px-1 py-0.5 hover:bg-neutral-800" onClick={cancelQty}>
          {t("inventory.qty.cancel")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

// A crewmate's two hands, left and right: what they hold, to drag to and
// from. A two-handed item shows in the right box and dimmed in the left.
export function HandBoxes({ crew, name, onMove = moveInInventory, size = "sm", tabbable = true, tipOf, onQuick, onUse, skin, merged = false, className = "flex gap-0.5" }: {
  // a two-handed item is shown in one wide box (the right hand's) instead of in both
  merged?: boolean;
  skin?: string;
  className?: string;
  crew: string;
  name: string;
  onMove?: MoveFn;
  size?: SlotSize;
  tabbable?: boolean;
  tipOf?: (slot: Slot) => string | undefined;
  onQuick?: (slotKey: string) => void;
  // a click on a hand box uses what it holds (the party dock's)
  onUse?: (hand: HandIndex) => boolean;
}) {
  const inventory = useInventory();
  const view = handView(inventory, crew, itemRules);
  const wide = merged && view.leftBlocked;
  return (
    <div className={`${className}${wide ? " merged" : ""}`}>
      {!wide && <SlotBox
        skin={skin}
        slotKey={locKey(handLoc(crew, LEFT))}
        slot={view.left}
        ghost={view.leftBlocked ? view.right : null}
        onMove={onMove}
        size={size}
        label={t("inventory.hand.leftShort")}
        title={t("inventory.hand.left", { name })}
        tabIndex={tabbable ? undefined : -1}
        tip={tipOf && (view.left ?? (view.leftBlocked ? view.right : null)) ? tipOf((view.left ?? view.right)!) : undefined}
        onQuick={onQuick}
        onUse={onUse && (() => onUse(LEFT))}
      />}
      <SlotBox
        skin={wide && skin ? `${skin} wide` : skin}
        slotKey={locKey(handLoc(crew, RIGHT))}
        slot={view.right}
        onMove={onMove}
        size={size}
        label={t("inventory.hand.rightShort")}
        title={t("inventory.hand.right", { name })}
        tabIndex={tabbable ? undefined : -1}
        tip={view.right ? tipOf?.(view.right) : undefined}
        onQuick={onQuick}
        onUse={onUse && (() => onUse(RIGHT))}
      />
    </div>
  );
}

// A crewmate's two quick slots (potions and food): drag them in from the backpack, a click uses one up.
export function QuickBoxes({ crew, name, skin, className = "flex gap-0.5", onUse }: { crew: string; name: string; skin?: string; className?: string; onUse?: (quick: number) => boolean }) {
  const inventory = useInventory();
  const pair = handsOf(inventory, quickCrew(crew));
  return (
    <div className={className}>
      {([0, 1] as const).map((q) => (
        <SlotBox
          key={q}
          skin={skin}
          slotKey={locKey(handLoc(quickCrew(crew), q))}
          slot={pair[q]}
          onMove={moveInInventory}
          label={String(q + 1)}
          title={t("inventory.quick", { name })}
          tabIndex={-1}
          onUse={onUse && (() => onUse(q))}
        />
      ))}
    </div>
  );
}

// A crewmate's worn armour: one box per place (head, neck, body, hands, belt, ring, feet), set around a figure.
export function GearBoxes({ crew, name, skin, className = "fui-equip" }: { crew: string; name: string; skin?: string; className?: string }) {
  const inventory = useInventory();
  return (
    <div className={className}>
      {GEAR_SLOTS.map((g) => (
        <div key={g} className={`gear-${g}`}>
          <SlotBox
            skin={skin}
            slotKey={locKey(handLoc(gearCrew(g, crew), 0))}
            slot={handsOf(inventory, gearCrew(g, crew))[0]}
            onMove={moveInInventory}
            title={`${name}: ${t(`fantasyUi.gear.${g}`)}`}
            tabIndex={-1}
          />
        </div>
      ))}
    </div>
  );
}

// --- what an item is ---

export const infoTexts: Texts = { t: (key, values) => t(key as Key, values), has: hasKey };

// the stack in the place a slot key names (the left hand shows a two-handed item the right holds)
export function slotOfKey(inv: Inventory, key: string): Slot | null {
  // (the ingredient pouch: "pouch:3" - not a place things move between)
  const pouch = /^pouch:(\d+)$/.exec(key);
  if (pouch) return pouchOf(inv)[Number(pouch[1])] ?? null;
  const loc = parseLoc(key);
  if (!loc) return null;
  if (loc.kind === "hand" && loc.hand === LEFT) {
    const view = handView(inv, loc.crew, itemRules);
    return view.left ?? (view.leftBlocked ? view.right : null);
  }
  return slotAt(inv, loc);
}

// an item's description as one line, for a tooltip
export const infoLine = (slot: Slot): string => {
  const info = itemInfo(slot.item, infoTexts, slot.uid, getMeta().weapons);
  return [info.name, ...info.lines].join(" ");
};

// The area that says what an item is: its name and its lines (or `empty` when
// there is none to show); `extra` goes last (a shop's price). Its height is
// fixed, so the panel around it never changes size with the text (a panel that
// grew under the pointer made the item lose the hover and the panel shrink
// again, every frame): a long text scrolls inside it.
const INFO_BOX = "h-[6.5em] overflow-y-auto border-t border-neutral-700 pt-1";
export function InfoArea({ slot, empty, extra, onDrop }: {
  slot: Slot | null;
  empty: string;
  extra?: string;
  // a Drop button beside the name (the inventory panel's: the item onto the floor); not in a shop's
  onDrop?: (at: { x: number; y: number }, choose: boolean) => void;
}) {
  if (!slot) return <div className={INFO_BOX + " text-neutral-500"}>{empty}</div>;
  const info = itemInfo(slot.item, infoTexts, slot.uid, getMeta().weapons);
  return (
    <div className={INFO_BOX} aria-live="polite" tabIndex={-1}>
      <div className="flex items-start justify-between gap-2 text-amber-200">
        <span>
          {info.name}
          {slot.qty > 1 && <span className="text-neutral-400"> x{slot.qty}</span>}
        </span>
        {onDrop && (
          <button
            type="button"
            title={t("inventory.dropTitle")}
            className="shrink-0 rounded-sm border border-neutral-600 px-1.5 leading-tight text-neutral-200 hover:border-amber-300 hover:text-amber-200"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              onDrop({ x: r.left + r.width / 2, y: r.top }, e.shiftKey);
            }}
          >
            {t("inventory.drop")}
          </button>
        )}
      </div>
      <ul className="mt-0.5 space-y-0.5 text-neutral-300">
        {info.lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
        {extra && <li className="text-emerald-300">{extra}</li>}
      </ul>
    </div>
  );
}

// A "?" button that opens a short text over the panel (not in its layout: the
// panel keeps its size) - the long how-to lines live behind it.
export function HelpTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={t("inventory.helpTitle")}
        title={t("inventory.helpTitle")}
        onClick={() => setOpen((v) => !v)}
        className={"h-4 w-4 rounded-full border text-[10px] leading-none " + (open ? "border-amber-300 text-amber-200" : "border-neutral-500 text-neutral-400 hover:text-neutral-100")}
      >
        ?
      </button>
      {open && (
        <span role="note" className="absolute right-0 top-5 z-10 block w-64 rounded border border-neutral-500 bg-neutral-900 p-2 text-[11px] leading-snug text-neutral-200 shadow-xl">
          {text}
        </span>
      )}
    </span>
  );
}

// the item under the pointer while one is dragged
export function DragGhost() {
  const drag = useDrag();
  if (!drag) return null;
  return (
    <div
      className="pointer-events-none fixed z-[200] h-11 w-11 rounded-sm border border-amber-300 bg-black/80 opacity-90"
      style={{ left: drag.x - 22, top: drag.y - 22 }}
    >
      <ItemIcon item={drag.slot.item} uid={drag.slot.uid} />
    </div>
  );
}
