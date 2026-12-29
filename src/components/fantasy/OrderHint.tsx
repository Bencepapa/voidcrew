// The hint for the party's order, over the crew cards: a white finger drags the hero's portrait from the front row to the
// back. The world stands still meanwhile (see App). It goes when a portrait has been moved - or with any key, or a press
// beside the cards: nobody has to do it.
import { useEffect, useRef } from "react";
import { t } from "../../i18n";
import type { Crewmate } from "../../game/types";
import { slotsOf, useSlotsRevision } from "../../game/partySlots";
import { Avatar } from "../PartyPanel";
import { showCrew } from "./fantasyUiState";
import type { Rect } from "./fantasyLayout";
import "../moveHint.css";

const CARD_W = 300, CARD_H = 350;

export function OrderHint({ crew, cards, covered, onDone }: {
  crew: Crewmate[];
  // where the crew cards are; null: their panel is shut (the hint opens it)
  cards: Rect | null;
  // something lies over the cards (a character sheet)
  covered: boolean;
  onDone: () => void;
}) {
  const slots = slotsOf(crew.map((c) => c.id));
  const hero = Math.max(0, crew.findIndex((c) => c.id === "balzaali"));
  const slot = slots[hero];
  const order = useSlotsRevision();
  const first = useRef(order);
  const done = useRef(onDone);
  done.current = onDone;
  // (moved, or standing in the back already)
  const settled = slot >= 2 || order !== first.current;
  useEffect(() => { if (settled) done.current(); }, [settled]);
  const shut = !cards;
  useEffect(() => { if (shut) showCrew(); }, [shut]);
  useEffect(() => {
    const onKey = () => done.current();
    const onPress = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.(".fui-cards, .fui-sheetbox")) done.current(); };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
    };
  }, []);
  if (!cards || covered || settled) return null;
  const left = (slot % 2) * CARD_W;
  return (
    <div className="order-hint" role="status" style={{ left: cards.x, top: cards.y, width: cards.w, height: 2 * CARD_H }}>
      <div className="order-hint-target" style={{ left: left + 8, top: CARD_H + 8, width: CARD_W - 16, height: CARD_H - 16 }} />
      <div className="order-hint-drag" style={{ left: left + 2, top: 2, ["--order-hint-way" as string]: `${CARD_H}px` }} aria-hidden="true">
        <Avatar mate={crew[hero]} className="order-hint-ghost" />
        <svg className="order-hint-finger" viewBox="0 0 64 88">
          <path d="M24 46V12a7 7 0 0 1 14 0v24l15 4c5 1.5 8 5 7 10l-3 18c-1 7-6 12-13 12H33c-5 0-9-2-12-6L6 56c-3-4 2-10 8-7z" />
        </svg>
      </div>
      <p style={{ left: CARD_W - left + 14, top: CARD_H + 40, width: CARD_W - 28 }}>
        {t("fantasyUi.orderHint", { name: crew[hero].name })}
        <small>{t("fantasyUi.orderHint.why")}</small>
      </p>
    </div>
  );
}
