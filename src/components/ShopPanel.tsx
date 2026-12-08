import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PACK_COLS, parseLoc, slotAt, type Slot } from "../game/inventory";
import { getInventory, changeInventory, moveItem, useInventory } from "../game/inventoryStore";
import { itemName, itemRules, itemValue } from "../game/itemRules";
import { getMeta, setCredits, useMeta } from "../game/meta";
import { UNLIMITED, buy, buyPrice, sell, sellPrice, type Deal, type ShopRules } from "../game/shop";
import { getShopDef } from "../game/shopCatalog";
import { getShopStock, setShopStock, useShopStock } from "../game/shopStore";
import { t } from "../i18n";
import { useSharedImages } from "../render/sharedImages";
import { HelpTip, InfoArea, QtyPopover, SlotGrid, setMover, slotOfKey } from "./InventorySlots";
import { focusNeighbor } from "./InventoryPanel";
import { setFantasyUiState, showMode, useShopHost } from "./fantasy/fantasyUiState";
import { setShopMortars } from "../game/workshopStore";
import { cancelDrag, cancelQty, clearInfo, clearSelection, useInfoSlot, useSelectedSlot, useSlotNotice } from "./slotDrag";

const rules: ShopRules = { ...itemRules, value: itemValue };
const SHOP_PREFIX = "shop:";
const SHOP_COLS = 6;
const shopKey = (index: number) => `${SHOP_PREFIX}${index}`;
const isShopKey = (key: string) => key.startsWith(SHOP_PREFIX);

type Msg = { text: string; bad: boolean } | null;

// The shop window (opened by a dialogue's @shop, see DialoguePopup): the
// shop's stock on one side, the party's backpack on the other. The crew's hand
// boxes are the party dock's (it stays usable above this window: a hand can sell
// to the shop, a purchase can go into a hand). Buy by dragging a stock item to a
// backpack cell or a hand (one at a time), sell by dragging an item (the whole
// stack) to the shop; shift+click, double click or shift+Enter does the quick
// one (a buy goes into the backpack, a sale to the shop). Letting go of a drag
// with Shift held, or Ctrl+click, asks how many first (QtyPopover). A plain click only shows what the item is
// and its price (the info area). The keys are the window's while it's open:
// arrows move, Enter/Space pick up and put down (the keyboard's way of
// dragging), Esc cancels what's picked up, then closes the shop. The stock changes
// only for this session (see shopStore.ts).
export function ShopPanel({ shopId, partyDock, onClose, intro }: {
  shopId: string;
  // simple shop (no dialogue): who greets and what they say, shown above the stock
  intro?: { portrait?: string; text: string; npc?: string };
  partyDock: HTMLElement | null;
  onClose: () => void;
}) {
  const def = getShopDef(shopId);
  const stock = useShopStock(shopId);
  const inventory = useInventory();
  const credits = useMeta().credits;
  const selected = useSelectedSlot();
  const notice = useSlotNotice();
  const images = useSharedImages();
  const root = useRef<HTMLElement>(null);
  const [bottomInset, setBottomInset] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  const rates = { buyRate: def?.buyRate ?? 1, sellRate: def?.sellRate ?? 0.5 };
  // the fantasy screen: the shop opens beside its backpack (the bag is the backpack; an alchemist's mortars work)
  const host = useShopHost();
  const fantasy = host !== null;
  const mortars = fantasy && !!def?.mortars;
  // the fantasy world pays in gold, not credits
  const tm = (key: "shop.bought" | "shop.sold" | "shop.buyTip" | "shop.pickedBuy" | "shop.pickedSell" | "shop.priceBuy" | "shop.priceSell", vars: Record<string, string | number>) =>
    t(fantasy ? (`fantasyUi.${key}` as "fantasyUi.shop.bought") : key, vars);
  useEffect(() => {
    if (!fantasy) return;
    setFantasyUiState({ shopOpen: true });
    showMode("bag");
    return () => setFantasyUiState({ shopOpen: false });
  }, [fantasy]);
  useEffect(() => {
    setShopMortars(mortars);
    return () => setShopMortars(false);
  }, [mortars]);

  useLayoutEffect(() => {
    if (!partyDock) {
      setBottomInset(0);
      return;
    }
    const update = () => setBottomInset(Math.max(0, window.innerHeight - partyDock.getBoundingClientRect().top));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(partyDock);
    if (partyDock.parentElement) observer.observe(partyDock.parentElement);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [partyDock]);

  // --- the deals (they read the live state, so a stale render can't misprice) ---

  const finish = (deal: Deal, bought: boolean): string | null => {
    if (!deal.ok) return deal.reason;
    changeInventory(() => deal.inv);
    setCredits(deal.credits);
    setShopStock(shopId, deal.stock);
    setMsg({ text: tm(bought ? "shop.bought" : "shop.sold", { item: itemName(deal.item), qty: deal.qty, n: deal.amount }), bad: false });
    return null;
  };
  // (`qty`: how many - buying defaults to one, selling to the whole stack)
  const doBuy = (index: number, to: string | null, qty = 1): string | null => {
    const loc = to === null ? null : parseLoc(to);
    if (to !== null && !loc) return "place";
    return finish(buy(getInventory(), getMeta().credits, getShopStock(shopId), rates, index, loc, rules, qty), true);
  };
  const doSell = (from: string, qty?: number): string | null => {
    const loc = parseLoc(from);
    if (!loc) return "place";
    return finish(sell(getInventory(), getMeta().credits, getShopStock(shopId), rates, loc, rules, qty), false);
  };

  // every move of the window (dragging, click and click, the dock's hand boxes too)
  const onMove = (from: string, to: string, qty?: number): string | null => {
    setMsg(null);
    if (isShopKey(from)) return isShopKey(to) ? "same" : doBuy(Number(from.slice(SHOP_PREFIX.length)), to, qty);
    if (isShopKey(to)) return doSell(from, qty);
    const result = moveItem(from, to, qty);
    return result.ok ? null : result.reason;
  };
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const quick = (key: string, qty?: number): string | null => {
    clearSelection();
    setMsg(null);
    const reason = isShopKey(key) ? doBuy(Number(key.slice(SHOP_PREFIX.length)), null, qty) : doSell(key, qty);
    if (reason) setMsg({ text: t(`shop.fail.${reason}` as "shop.fail.full"), bad: true });
    return null;
  };
  // the most that can be chosen: a shop item - what it has (unlimited: what the
  // credits buy, at most 99); yours - the stack
  const maxBuy = (entry: (typeof stock)[number]): number => {
    const price = buyPrice(rates, entry, rules);
    const afford = price > 0 ? Math.floor(credits / price) : 99;
    return Math.max(1, Math.min(entry.qty === UNLIMITED ? 99 : entry.qty, afford, 99));
  };

  // the dock's hand boxes are drop targets for the shop too
  useEffect(() => {
    setMover((from, to) => onMoveRef.current(from, to));
    return () => setMover(null);
  }, []);

  // focus goes into the window (the first cell), and back where it was when it closes
  useEffect(() => {
    const previous = document.activeElement;
    root.current?.querySelector<HTMLElement>("[data-slot]")?.focus();
    return () => {
      cancelQty();
      clearSelection();
      clearInfo();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // (the quantity chooser takes its own typing; only Esc is the window's)
      if (e.key !== "Escape" && e.target instanceof Element && e.target.closest("[data-qty]")) return;
      const swallow = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      if (e.key === "Escape") {
        swallow();
        // (first a drag, then what's picked up, then the shop)
        if (!e.repeat && !cancelDrag() && !clearSelection()) latest.current();
      } else if (e.key.startsWith("Arrow")) {
        swallow();
        if (root.current) focusNeighbor(root.current, e.key);
      } else if (e.key === "Enter" || e.key === " ") {
        // (a focused cell or button acts on it, as a button does; with shift: the quick move)
        const active = document.activeElement;
        if (!(active instanceof HTMLButtonElement && root.current?.contains(active))) e.preventDefault();
        e.stopImmediatePropagation();
      } else {
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);

  // --- what is shown ---

  const cells = Math.max(2 * SHOP_COLS, Math.ceil((stock.length + 1) / SHOP_COLS) * SHOP_COLS);
  const shopSlots: (Slot | null)[] = Array.from({ length: cells }, (_, i) => {
    const e = stock[i];
    return e ? { item: e.item, qty: e.qty === UNLIMITED ? 1 : e.qty } : null;
  });
  const sellTip = (slot: Slot) => {
    const each = sellPrice(rates, slot.item, rules);
    return each > 0 ? t("shop.sellTip", { n: each * slot.qty }) : t("shop.noSale");
  };
  const portrait = def?.portrait ? images.find((image) => image.id === def.portrait) : undefined;
  const introPortrait = intro?.portrait ? images.find((image) => image.id === intro.portrait) : undefined;

  // the item clicked or under the pointer: what it is, and what it costs or fetches
  const infoKey = useInfoSlot();
  let infoSlot: Slot | null = null;
  let infoPrice: string | undefined;
  if (infoKey && isShopKey(infoKey)) {
    infoSlot = shopSlots[Number(infoKey.slice(SHOP_PREFIX.length))] ?? null;
    const entry = stock[Number(infoKey.slice(SHOP_PREFIX.length))];
    if (entry) infoPrice = tm("shop.priceBuy", { n: buyPrice(rates, entry, rules) });
  } else if (infoKey) {
    infoSlot = slotOfKey(inventory, infoKey);
    if (infoSlot) {
      const each = sellPrice(rates, infoSlot.item, rules);
      infoPrice = each > 0 ? tm("shop.priceSell", { n: each * infoSlot.qty }) : t("shop.noSale");
    }
  }

  // what the picked-up item would do: a buy costs, a sale pays
  let hint: string | null = null;
  let after: number | null = null;
  if (selected) {
    if (isShopKey(selected)) {
      const entry = stock[Number(selected.slice(SHOP_PREFIX.length))];
      if (entry) {
        const price = buyPrice(rates, entry, rules);
        hint = tm("shop.pickedBuy", { item: itemName(entry.item), n: price });
        after = credits - price;
      }
    } else {
      const loc = parseLoc(selected);
      const slot = loc ? slotAt(inventory, loc) : null;
      if (slot) {
        const gain = sellPrice(rates, slot.item, rules) * slot.qty;
        hint = gain > 0 ? tm("shop.pickedSell", { item: itemName(slot.item), n: gain }) : t("shop.pickedNoSale", { item: itemName(slot.item) });
        after = gain > 0 ? credits + gain : null;
      }
    }
  }

  if (host) {
    const tip = infoSlot ? [itemName(infoSlot.item), infoPrice].filter(Boolean).join(" · ") : null;
    return createPortal(
      <section ref={root} role="dialog" aria-label={t("shop.title")} className="fui-panel fui-shop"
        onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        <header>
          {(portrait ?? introPortrait) && <img src={(portrait ?? introPortrait)!.url} alt="" />}
          <div>
            <div className="fui-label left">{def?.name ?? shopId}</div>
            <div className="fui-tiny" aria-live="polite">
              {t("fantasyUi.gold")}: <b>{credits}</b>
              {after !== null && after !== credits && <span className={after < 0 ? "fui-warn" : "fui-good"}> → {after}</span>}
            </div>
          </div>
          <button type="button" className="fui-shopclose" onClick={onClose} title={t("shop.close")} aria-label={t("shop.close")}>×</button>
        </header>
        {intro && <p className="fui-shopintro">{intro.npc && <b>{intro.npc}: </b>}{intro.text}</p>}
        {!def ? (
          <p className="fui-warn">{t("shop.missing", { id: shopId || t("dialogue.popup.ownShop") })}</p>
        ) : (
          <div className="fui-baggrid fui-shopgrid">
            <SlotGrid slots={shopSlots} cols={SHOP_COLS} keyOf={shopKey} onMove={onMove} skin="fui-slot"
              title={(i) => t("shop.cell", { n: i + 1 })}
              labelOf={(i) => (stock[i] ? String(buyPrice(rates, stock[i], rules)) : undefined)}
              tipOf={(i) => (stock[i] ? tm("shop.buyTip", { n: buyPrice(rates, stock[i], rules) }) : undefined)}
              badgeOf={(i) => (stock[i]?.qty === UNLIMITED ? "∞" : undefined)}
              onQuick={(key) => void quick(key)} onSplit={quick} maxQtyOf={(i) => (stock[i] ? maxBuy(stock[i]) : undefined)} />
          </div>
        )}
        {mortars && (
          <button type="button" className="fui-btn fui-shopmortars" title={t("fantasyUi.shopMortarsTip")} onClick={() => showMode("workshop")}>
            {t("fantasyUi.shopMortars")}
          </button>
        )}
        <QtyPopover />
        <p className="fui-tiny fui-shopline" aria-live="polite">
          {notice ? <span className="fui-warn">{t(`shop.fail.${notice}` as "shop.fail.full")}</span>
            : msg ? <span className={msg.bad ? "fui-warn" : "fui-good"}>{msg.text}</span>
            : hint ?? tip ?? t("fantasyUi.shopHint")}
        </p>
      </section>,
      host,
    );
  }

  return (
    <div
      className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center bg-black/50 p-3"
      style={{ bottom: bottomInset }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <section
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-label={t("shop.title")}
        className="pointer-events-auto flex max-h-full w-full max-w-xl flex-col gap-2 overflow-auto rounded border border-neutral-500 bg-neutral-950 p-3 font-mono text-[11px] text-neutral-200 shadow-xl"
      >
        <header className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2 text-amber-200">
            {portrait && <img src={portrait.url} alt="" className="h-7 w-7 shrink-0 rounded-sm object-cover" />}
            <span className="truncate">{(def?.name ?? shopId).toUpperCase()}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="text-neutral-400" aria-live="polite">
              {t("shop.credits")} <span className="text-amber-200">{credits} cr</span>
              {after !== null && after !== credits && <span className={after < 0 ? "text-red-300" : "text-emerald-300"}> {"->"} {after} cr</span>}
            </span>
            <HelpTip text={t("shop.help")} />
            <button type="button" onClick={onClose} className="px-1 text-neutral-400 hover:text-neutral-100" title={t("shop.close")} aria-label={t("shop.close")}>
              ×
            </button>
          </span>
        </header>
        {intro && (
          <div className="flex items-start gap-3">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded border border-neutral-700 bg-neutral-900">
              {introPortrait ? (
                <img src={introPortrait.url} alt={introPortrait.name} className="h-full w-full object-cover" />
              ) : (
                <svg viewBox="0 0 100 100" className="h-full w-full text-neutral-700" role="img" aria-label={t("dialogue.popup.noPortrait")}>
                  <circle cx="50" cy="36" r="17" fill="currentColor" />
                  <path d="M16 100c0-24 14-38 34-38s34 14 34 38z" fill="currentColor" />
                </svg>
              )}
            </div>
            <div className="min-w-0 flex-1">
              {intro.npc && <p className="mb-1 text-[10px] uppercase tracking-wide text-neutral-400">{intro.npc}</p>}
              <p className="whitespace-pre-wrap break-words rounded border border-neutral-700 bg-neutral-900 p-2 text-[12px] text-neutral-100">{intro.text}</p>
            </div>
          </div>
        )}
        {!def ? (
          <p className="text-red-300">{t("shop.missing", { id: shopId || t("dialogue.popup.ownShop") })}</p>
        ) : (
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            <div>
              <div className="mb-1 text-neutral-400">{t("shop.stock")}</div>
              <SlotGrid
                slots={shopSlots}
                cols={SHOP_COLS}
                keyOf={shopKey}
                onMove={onMove}
                title={(i) => t("shop.cell", { n: i + 1 })}
                labelOf={(i) => (stock[i] ? String(buyPrice(rates, stock[i], rules)) : undefined)}
                tipOf={(i) => (stock[i] ? t("shop.buyTip", { n: buyPrice(rates, stock[i], rules) }) : undefined)}
                badgeOf={(i) => (stock[i]?.qty === UNLIMITED ? "∞" : undefined)}
                onQuick={(key) => void quick(key)}
                onSplit={quick}
                maxQtyOf={(i) => (stock[i] ? maxBuy(stock[i]) : undefined)}
              />
            </div>
            <div>
              <div className="mb-1 text-neutral-400">{t("shop.backpack")}</div>
              <SlotGrid
                slots={inventory.pack}
                cols={PACK_COLS}
                keyOf={(i) => `pack:${i}`}
                onMove={onMove}
                title={(i) => t("inventory.cell", { n: i + 1 })}
                tipOf={(_, slot) => sellTip(slot)}
                onQuick={(key) => void quick(key)}
                onSplit={quick}
              />
            </div>
          </div>
        )}
        <QtyPopover />
        <InfoArea slot={infoSlot} empty={t("shop.infoEmpty")} extra={infoPrice} />
        <p className="h-[1.4em] truncate text-neutral-500" aria-live="polite">
          {notice ? (
            <span className="text-red-300">{t(`shop.fail.${notice}` as "shop.fail.full")}</span>
          ) : msg ? (
            <span className={msg.bad ? "text-red-300" : "text-emerald-300"}>{msg.text}</span>
          ) : hint ? (
            <span className="text-amber-200">{hint}</span>
          ) : null}
        </p>
      </section>
    </div>
  );
}
