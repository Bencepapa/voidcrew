import { t } from "../i18n";
import { useSharedImages } from "../render/sharedImages";
import { useEffect, useState } from "react";
import type { Crewmate } from "../game/types";
import { storyName, useStoryRevision } from "../game/story/storyRuntime";
import { gameClock } from "../game/clock";
import { LEFT, RIGHT, effectiveHand, type HandIndex } from "../game/inventory";
import { handWeapon, useInventory } from "../game/inventoryStore";
import { itemRules } from "../game/itemRules";
import { readyAtOf, type ReadyAt } from "../game/handCooldown";
import { HandBoxes, infoLine } from "./InventorySlots";
import { useDropOverCrew } from "./slotDrag";

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="h-1.5 w-full bg-neutral-800/70 rounded-sm overflow-hidden">
      <div className="h-full rounded-sm" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

// re-renders a few times a second while a weapon cools down
export function useCooldownTick(readyAt: ReadyAt) {
  const [, setTick] = useState(0);
  const cooling = Object.values(readyAt).some((t) => t > gameClock.now());
  useEffect(() => {
    if (!cooling) return;
    const timer = setInterval(() => setTick((n) => n + 1), 100);
    return () => clearInterval(timer);
  }, [cooling]);
}

// each role's color, behind a crewmate with no portrait yet
const ROLE_TINT: Record<string, string> = {
  MARINE: "#5b2121",
  ENGINEER: "#5a4214",
  ANDROID: "#1f3357",
  MEDIC: "#1d4a2e",
  WARRIOR: "#6b2a1c",
  DWARF: "#6a4a1a",
  MAGE: "#47245f",
  NECROMANCER: "#47245f",
  ELF: "#2a5a2a",
};

// A crewmate's portrait: public/portraits/<id>.webp (made by
// scripts/make-portraits.ts) - or, until there is one, their initial on
// their role's color. Greyed and reddened when down.
export function Avatar({ mate, className }: { mate: Crewmate; className: string }) {
  const [missingUrl, setMissingUrl] = useState<string>();
  const down = mate.hp === 0;
  const images = useSharedImages();
  const url = images.find(image => image.id === mate.id && image.type === "portrait")?.url ?? `${import.meta.env.BASE_URL}portraits/${mate.id}.webp`;
  return (
    <div className={`relative overflow-hidden border border-neutral-700 bg-neutral-900 rounded-sm ${className}`}>
      {missingUrl === url ? (
        <div
          className="w-full h-full flex items-center justify-center font-bold text-neutral-200/60"
          style={{ background: `linear-gradient(160deg, ${ROLE_TINT[mate.role] ?? "#333"}, #0a0a0a)` }}
        >
          {mate.name[0]}
        </div>
      ) : (
        <img
          src={url}
          alt={mate.name}
          draggable={false}
          onError={() => setMissingUrl(url)}
          className={`w-full h-full object-cover ${down ? "grayscale opacity-60" : ""}`}
        />
      )}
      {down && <div className="absolute inset-0 bg-red-900/40" />}
    </div>
  );
}

// A crewmate's two hand boxes: a click on one uses what it holds (a weapon
// is fired, a potion drunk, see onUseHand); dragging moves the item. Under
// them a bar fills as the weapon in use cools down.
function CrewHands({
  mate,
  index,
  readyAt,
  aiming,
  onUseHand,
}: {
  mate: Crewmate;
  index: number;
  readyAt: ReadyAt;
  aiming: boolean;
  onUseHand: (index: number, hand: HandIndex) => boolean;
}) {
  // (the hands: re-drawn when something is moved or used up)
  const inventory = useInventory();
  // one thin bar under each hand box (a two-handed weapon's is the right one's)
  const bar = (hand: HandIndex) => {
    const real = effectiveHand(inventory, mate.id, hand, itemRules);
    const weapon = real === hand ? handWeapon(mate.id, hand) : undefined;
    if (!weapon) return <div key={hand} className="h-1 w-7" />;
    const left = Math.max(0, readyAtOf(readyAt, mate.id, hand) - gameClock.now());
    const fill = Math.max(0, Math.min(1, 1 - left / weapon.cooldownMs));
    return (
      <div key={hand} className="h-1 w-7 overflow-hidden rounded-sm bg-neutral-800/70" title={weapon.name}>
        <div className={`h-full ${left === 0 ? "bg-emerald-500/80" : "bg-emerald-700/60"}`} style={{ width: `${fill * 100}%` }} />
      </div>
    );
  };
  return (
    <div className={`pointer-events-auto flex flex-col gap-0.5 rounded-sm ${aiming ? "outline outline-1 outline-amber-300" : ""}`}>
      <HandBoxes crew={mate.id} name={mate.name} tabbable={false} tipOf={infoLine} onUse={(hand) => onUseHand(index, hand)} />
      <div className="flex gap-0.5">{[LEFT, RIGHT].map((hand) => bar(hand as HandIndex))}</div>
    </div>
  );
}

// The crew: name, bars and hands each - and their portrait, beside their
// stats when the screen is wide (landscape), under them when it's tall
// (portrait).
function SuitOxygen({ member }: { member: Crewmate }) {
  if (!member.maxO2) return null;
  const current = member.o2 ?? member.maxO2;
  return <>
    <div className="text-[9px] text-sky-200">{t("air.oxygen", { current, max: member.maxO2 })}</div>
    <Bar value={current} max={member.maxO2} color="#38bdf8" />
  </>;
}

export function PartyPanel({
  crew,
  compact,
  readyAt,
  aiming,
  onUseHand,
}: {
  crew: Crewmate[];
  compact?: boolean;
  readyAt: ReadyAt;
  // the crewmate aiming, if any
  aiming: number | null;
  // a click on a crewmate's hand box: true when it did something
  onUseHand: (index: number, hand: HandIndex) => boolean;
}) {
  useCooldownTick(readyAt);
  useStoryRevision();
  // (a character may have been named by the story, see `@name`)
  crew = crew.map((c) => { const name = storyName(c.id); return name ? { ...c, name } : c; });
  // (a loose item dragged from the view is over this card: it is a drop target, see worldDrop.ts)
  const dropOver = useDropOverCrew();
  const lit = (id: string) => (dropOver === id ? "outline outline-2 outline-emerald-400" : "");
  if (compact) {
    // translucent strip for the mobile overlay layout: name + bars only
    return (
      <div className="grid grid-cols-4 gap-1">
        {crew.map((c, i) => (
          <div key={c.id} data-drop-crew={c.id} className={`border border-neutral-700/70 bg-black/80 px-1 py-0.5 flex gap-1 ${lit(c.id)}`}>
            <Avatar mate={c} className="hidden landscape:block w-9 h-9 shrink-0 self-center" />
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <div className={`text-[11px] font-semibold truncate ${c.hp > 0 ? "text-neutral-200" : "text-red-400"}`}>
                {i + 1}: {c.name}
              </div>
              <Bar value={c.hp} max={c.maxHp} color="#dc2626" />
              <Bar value={c.en} max={c.maxEn} color="#2563eb" />
              <SuitOxygen member={c} />
              <Avatar mate={c} className="hidden portrait:block w-full aspect-[4/3]" />
              <CrewHands mate={c} index={i} readyAt={readyAt} aiming={aiming === i} onUseHand={onUseHand} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-2">
      {crew.map((c, i) => (
        <div key={c.id} data-drop-crew={c.id} className={`border border-neutral-700 bg-neutral-900/80 p-2 flex gap-2 ${lit(c.id)}`}>
          <Avatar mate={c} className="hidden landscape:block w-16 h-16 shrink-0 self-start" />
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] text-neutral-400">
              <span>
                {i + 1}: {c.name}
              </span>
              {c.hp === 0 && <span className="text-red-400">DOWN</span>}
            </div>
            <div className="text-[9px] text-neutral-500">{c.role}</div>
            <div className="text-[10px] text-neutral-300">HP {c.hp}/{c.maxHp}</div>
            <Bar value={c.hp} max={c.maxHp} color="#dc2626" />
            <div className="text-[10px] text-neutral-300">EN {c.en}/{c.maxEn}</div>
            <Bar value={c.en} max={c.maxEn} color="#2563eb" />
            <SuitOxygen member={c} />
            <Avatar mate={c} className="hidden portrait:block w-full aspect-[4/3]" />
            <CrewHands mate={c} index={i} readyAt={readyAt} aiming={aiming === i} onUseHand={onUseHand} />
          </div>
        </div>
      ))}
    </div>
  );
}
