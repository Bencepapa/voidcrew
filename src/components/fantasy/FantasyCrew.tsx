// The fantasy screen's crew: four places in 2×2 (top row = front row), a card each with portrait, name,
// HP / MANA and the two hands (a click uses what a hand holds, dragging moves it; a darkening shrinks from
// the left as the weapon cools down). A portrait dragged onto another place swaps the two (or moves to an
// empty one); a click opens the character sheet over the right column.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { t } from "../../i18n";
import type { Crewmate } from "../../game/types";
import { storyName, useStoryRevision } from "../../game/story/storyRuntime";
import { gameClock } from "../../game/clock";
import { LEFT, RIGHT, effectiveHand, handView, type HandIndex } from "../../game/inventory";
import { armorOf } from "../../game/armor";
import { shieldOf } from "../../game/statusEffects";
import { getInventory, handWeapon, useInventory } from "../../game/inventoryStore";
import { KNOWN_SPELLS, SPELLS } from "../../game/spells";
import { ATTRIBUTES, CREW_ATTRIBUTES, bonusesOf } from "../../game/attributes";
import type { Weapon } from "../../game/combat";
import type { Key } from "../../i18n";
import { itemRules } from "../../game/itemRules";
import { readyAtOf, type ReadyAt } from "../../game/handCooldown";
import { GearBoxes, HandBoxes, QuickBoxes, infoLine } from "../InventorySlots";
import { LightSlot } from "../LightSlot";
import { useDropOverCrew } from "../slotDrag";
import { Avatar, useCooldownTick } from "../PartyPanel";
import { setFantasyUiState } from "./fantasyUiState";
import { useFantasyUiPrefs } from "../../game/fantasyUiPrefs";
import { ClassIcon, StatusIcons, StatusLines } from "./CrewBadges";
import { placeMember, slotsOf, useSlotsRevision } from "../../game/partySlots";

export interface CrewProps {
  crew: Crewmate[];
  readyAt: ReadyAt;
  aiming: number | null;
  onUseHand: (index: number, hand: HandIndex) => boolean;
  onUseQuick?: (index: number, quick: number) => boolean;
  onReorder: (ids: string[]) => void;
  onDismiss: (id: string) => void;
}

const named = (crew: Crewmate[]) => crew.map((c) => { const name = storyName(c.id); return name ? { ...c, name } : c; });
// a hand's weapon in a line: damage (or healing), recharge, reach, stun
const weaponLine = (w: Weapon | undefined): string => {
  if (!w) return t("fantasyUi.sheet.noWeapon");
  const [lo, hi] = w.amount;
  const parts = [w.kind === "heal" ? t("fantasyUi.sheet.heals", { lo, hi }) : t("fantasyUi.sheet.damage", { lo, hi }), t("fantasyUi.sheet.recharge", { s: (w.cooldownMs / 1000).toFixed(1) })];
  if (w.range) parts.push(t("fantasyUi.sheet.range", { n: w.range }));
  if (w.stunMs) parts.push(t("fantasyUi.sheet.stun", { s: (w.stunMs / 1000).toFixed(1) }));
  return `${w.name}: ${parts.join(" · ")}`;
};
const rowName = (pos: number) => t(pos < 2 ? "fantasyUi.frontRow" : "fantasyUi.backRow");

function Bars({ c, x, y, w, gap = 46, h }: { c: Crewmate; x: number; y: number; w: number; gap?: number; h?: number }) {
  return (
    <>
      {([["HP", c.hp, c.maxHp, "#c8261f"], [t("fantasyUi.mana"), c.en, c.maxEn, "#2f55e0"]] as const).map(([label, v, max, color], k) => (
        <div key={label} className="fui-bar" style={{ left: x, top: y + k * gap, width: w, height: h }}>
          {label} {v}/{max}
          <b><i style={{ width: `${Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100))}%`, background: color }} /></b>
        </div>
      ))}
    </>
  );
}

// the darkening over a cooling hand: how much of the wait is left
function Cooling({ mate, readyAt, merge }: { mate: Crewmate; readyAt: ReadyAt; merge: boolean }) {
  const inventory = useInventory();
  const wide = merge && handView(inventory, mate.id, itemRules).leftBlocked;
  const shade = (hand: HandIndex) => {
    if (effectiveHand(inventory, mate.id, hand, itemRules) !== hand) return 0;
    const weapon = handWeapon(mate.id, hand);
    if (!weapon) return 0;
    const left = Math.max(0, readyAtOf(readyAt, mate.id, hand) - gameClock.now());
    return Math.min(1, left / weapon.cooldownMs);
  };
  return (
    <>
      {[LEFT, RIGHT].map((hand) => {
        const part = shade(hand as HandIndex);
        const full = wide ? 210 : 104;
        return part > 0 ? <div key={hand} className="fui-cooling" style={{ left: 16 + (wide ? 0 : hand * 106) + full * (1 - part), top: 194, width: full * part, height: 136 }} /> : null;
      })}
    </>
  );
}

// dragging a portrait to another place (after 8 px): returns the handlers and the place it is over
function usePortraitDrag(crew: Crewmate[], onClick: (index: number) => void) {
  const start = useRef<{ x: number; y: number; index: number; moved: boolean } | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const placeAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest("[data-crew-pos]") as HTMLElement | null;
    return el ? Number(el.dataset.crewPos) : null;
  };
  const down = (index: number) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, index, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent) => {
    const s = start.current;
    if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) return;
    s.moved = true;
    setOver(placeAt(e.clientX, e.clientY));
  };
  const up = (e: ReactPointerEvent) => {
    const s = start.current;
    start.current = null;
    setOver(null);
    if (!s) return;
    if (!s.moved) return onClick(s.index);
    const to = placeAt(e.clientX, e.clientY);
    if (to === null) return;
    placeMember(crew.map((c) => c.id), crew[s.index].id, to);
  };
  return { down, move, up, over, dragging: (i: number) => start.current?.moved && start.current.index === i };
}

export function CrewCards(p: CrewProps & { mobile?: boolean; onSheet: (index: number) => void }) {
  useCooldownTick(p.readyAt);
  useStoryRevision();
  const crew = named(p.crew);
  const dropOver = useDropOverCrew();
  useSlotsRevision();
  const slots = slotsOf(crew.map((c) => c.id));
  const drag = usePortraitDrag(crew, p.onSheet);
  const merge = useFantasyUiPrefs().mergeHands;
  // (the mobile GUI: a narrower portrait, bigger name and bars - concept/ui-review/mockup/mockup.js cards())
  const pw = p.mobile ? 108 : 128, tx = 18 + pw + 8, tw = 296 - pw - 38;
  return (
    <>
      {[0, 1, 2, 3].map((pos) => {
        const x = (pos % 2) * 300, y = Math.floor(pos / 2) * 350;
        const at = slots.indexOf(pos);
        const c = crew[at];
        const lit = (c && dropOver === c.id) || drag.over === pos ? " lit" : "";
        if (!c) {
          return (
            <div key={pos} data-crew-pos={pos} className={`fui-card fui-vacant${lit}`} style={{ left: x + 2, top: y + 2, width: 296, height: 346 }} />
          );
        }
        const down = c.hp <= 0;
        return (
          <div key={c.id} data-crew-pos={pos} data-drop-crew={c.id} className={`fui-panel fui-card${lit}${p.aiming === at ? " aiming" : ""}`} style={{ left: x + 2, top: y + 2, width: 296, height: 346 }}>
            <div className="fui-in" style={{ left: -20, top: -20 }}>
              <div className={`fui-portrait${down ? " dead" : ""}`} style={{ left: 18, top: 20, width: pw, height: 164 }}
                title={t("fantasyUi.portraitTip", { name: c.name })}
                onPointerDown={drag.down(at)} onPointerMove={drag.move} onPointerUp={drag.up} onPointerCancel={drag.up}>
                <Avatar mate={c} className="h-full w-full !border-0" />
              </div>
              <ClassIcon c={c} x={22} y={24} size={34} />
              <div className="fui-name" style={{ left: tx, top: p.mobile ? 20 : 24, width: tw + 6 }}>{c.name}</div>
              <StatusIcons id={c.id} x={22} y={150} />
              {!p.mobile && <div className="fui-tiny" style={{ left: tx, top: 60, width: tw + 6 }}>{rowName(pos)}</div>}
              <Bars c={c} x={tx} y={p.mobile ? 62 : 84} w={tw} gap={p.mobile ? 62 : 46} h={p.mobile ? 56 : undefined} />
              <HandBoxes crew={c.id} name={c.name} skin="fui-slot" merged={merge} tabbable={false} tipOf={infoLine} onUse={(hand) => p.onUseHand(at, hand)}
                className={`fui-hands${down ? " off" : ""}`} />
              <QuickBoxes crew={c.id} name={c.name} skin="fui-slot" className={`fui-quick`} onUse={(q) => p.onUseQuick?.(at, q) ?? false} />
              <Cooling mate={c} readyAt={p.readyAt} merge={merge} />
            </div>
          </div>
        );
      })}
    </>
  );
}

export function CharacterSheet(p: CrewProps & { index: number; height: number; onSheet: (index: number | null) => void }) {
  useCooldownTick(p.readyAt);
  useStoryRevision();
  useInventory();
  useSlotsRevision();
  const merge = useFantasyUiPrefs().mergeHands;
  const crew = named(p.crew);
  const [asking, setAsking] = useState(false);
  const c = crew[p.index];
  if (!c) return null;
  const slot = slotsOf(crew.map((m) => m.id))[p.index];
  const known = KNOWN_SPELLS.map((id) => SPELLS[id]).filter((s) => s && s.caster === c.id);
  const defense = armorOf(getInventory(), c.id, shieldOf(c.id, gameClock.now()));
  return (
    <div className="fui-panel fui-sheet" style={{ left: 2, top: 2, width: 596, height: p.height - 4 }}>
      <div className="fui-in" style={{ left: -20, top: -20 }}>
        {crew.map((m, i) => (
          <button key={m.id} type="button" data-drop-crew={m.id} className={`fui-portrait small${i === p.index ? " chosen" : ""}${m.hp <= 0 ? " dead" : ""}`}
            style={{ left: 24 + i * 84, top: 22, width: 74, height: 84 }} title={m.name} onClick={() => { setAsking(false); p.onSheet(i); }}>
            <Avatar mate={m} className="h-full w-full !border-0" />
          </button>
        ))}
        <button type="button" className="fui-btn" style={{ left: 368, top: 28, width: 118, height: 72, fontSize: 16 }} onClick={() => setFantasyUiState({ mode: "bag" })}>{t("fantasyUi.mode.bag")}</button>
        <button type="button" className="fui-btn" style={{ left: 494, top: 28, width: 80, height: 72 }} aria-label={t("dialog.close")} onClick={() => p.onSheet(null)}>✕</button>
        <div data-drop-crew={c.id} className={`fui-portrait${c.hp <= 0 ? " dead" : ""}`} style={{ left: 24, top: 120, width: 220, height: 270 }}>
          <Avatar mate={c} className="h-full w-full !border-0" />
        </div>
        <StatusIcons id={c.id} x={30} y={352} />
        <ClassIcon c={c} x={262} y={116} size={50} />
        <div className="fui-title left" style={{ left: 318, top: 122, width: 254 }}>{c.name}</div>
        <div className="fui-label left" style={{ left: 262, top: 184, width: 310 }}>{c.role.toLowerCase()} · {rowName(slot).toLowerCase()}</div>
        <Bars c={c} x={262} y={218} w={306} gap={50} />
        <div className="fui-label" style={{ left: 20, top: 404, width: 560 }}>{t("fantasyUi.equipment")} · {t("fantasyUi.defense", { n: defense })}</div>
        <GearBoxes crew={c.id} name={c.name} skin="fui-slot" />
        {/* (the party has one light, and Balzaali carries it: only his sheet shows the place) */}
        {c.id === "balzaali" && (
          <div className="fui-light" style={{ left: 262, top: 344, width: 320 }}>
            <LightSlot skin="fui-slot" />
          </div>
        )}
        <HandBoxes crew={c.id} name={c.name} skin="fui-slot" merged={merge} tabbable={false} tipOf={infoLine} onUse={(hand) => p.onUseHand(p.index, hand)} className="fui-hands sheet" />
        <div className="fui-tiny" style={{ left: 372, top: 560, width: 198 }}>{t("fantasyUi.hands")}</div>
        <QuickBoxes crew={c.id} name={c.name} skin="fui-slot" className="fui-quick sheet" onUse={(q) => p.onUseQuick?.(p.index, q) ?? false} />
        {CREW_ATTRIBUTES[c.id] && (
          <div className="fui-text" style={{ left: 34, top: 940, width: 340 }}>
            <div className="font-bold">{t("fantasyUi.attr.title")}</div>
            <div className="grid grid-cols-2 gap-x-4">
              {ATTRIBUTES.map((a) => {
                const value = CREW_ATTRIBUTES[c.id][a];
                const tip = bonusesOf(a, value).map(([key, n]) => `${t(`fantasyUi.attr.${key}` as Key)} ${n > 0 ? "+" : ""}${n}`).join(", ");
                return (
                  <div key={a} className="flex justify-between" title={tip}>
                    <span>{t(`fantasyUi.attr.${a}` as Key)}</span><b>{value}</b>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="fui-label" style={{ left: 20, top: 652, width: 560 }}>{t("fantasyUi.statusEffects")}</div>
        <div className="fui-text" style={{ left: 34, top: 684, width: 530 }}><StatusLines id={c.id} /></div>
        <div className="fui-label" style={{ left: 20, top: 740, width: 560 }}>{t("fantasyUi.sheet.combat")}</div>
        <div className="fui-text fui-sheetlines" style={{ left: 34, top: 772, width: 530 }}>
          <div>{t("fantasyUi.sheet.leftHand")} · {weaponLine(handWeapon(c.id, LEFT))}</div>
          <div>{t("fantasyUi.sheet.rightHand")} · {weaponLine(handWeapon(c.id, RIGHT))}</div>
          <div>{t(slot < 2 ? "fantasyUi.sheet.rowFront" : "fantasyUi.sheet.rowBack")}</div>
          {known.length > 0 && <div>{t("fantasyUi.sheet.spells")}: {known.map((s) => `${t(`fantasyUi.spell.${s.id}` as Key)} (${s.mana})`).join(", ")}</div>}
        </div>
        {crew.length > 1 && (
          <button type="button" className="fui-btn" style={{ left: 400, top: Math.min(990, p.height - 90), width: 170, height: 62, fontSize: 16 }}
            onClick={() => {
              if (!asking) return setAsking(true);
              setAsking(false);
              p.onDismiss(c.id);
              p.onSheet(null);
            }}>
            {asking ? t("fantasyUi.sure") : t("fantasyUi.dismiss")}
          </button>
        )}
      </div>
    </div>
  );
}

// the sliding layouts' small portraits (the crew panel closed): HP and MANA strips; a click opens the crew panel
export function MiniCrew(p: CrewProps & { places: { x: number; y: number }[]; onOpen: () => void }) {
  useStoryRevision();
  const crew = named(p.crew);
  const dropOver = useDropOverCrew();
  useSlotsRevision();
  const slots = slotsOf(crew.map((m) => m.id));
  return (
    <>
      {crew.slice(0, 4).map((c, i) => {
        const pos = i;
        const { x, y } = p.places[slots[i]] ?? p.places[pos];
        return (
          <button key={c.id} type="button" data-drop-crew={c.id} className={`fui-mini${dropOver === c.id ? " lit" : ""}${p.aiming === pos ? " aiming" : ""}`}
            style={{ left: x, top: y, width: 128, height: 175 }} title={c.name} aria-label={c.name} onClick={p.onOpen}>
            <span className={`fui-portrait${c.hp <= 0 ? " dead" : ""}`} style={{ left: 0, top: 0, width: 128, height: 150 }}>
              <Avatar mate={c} className="h-full w-full !border-0" />
            </span>
            <StatusIcons id={c.id} x={4} y={114} />
            {([[c.hp, c.maxHp, "#c8261f"], [c.en, c.maxEn, "#2f55e0"]] as const).map(([v, max, color], k) => (
              <span key={k} className="fui-strip" style={{ left: 0, top: 153 + k * 11, width: 128, height: 9 }}>
                <i style={{ width: `${Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100))}%`, background: color }} />
              </span>
            ))}
          </button>
        );
      })}
    </>
  );
}