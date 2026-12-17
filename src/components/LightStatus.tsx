import { handsOf, lightCrewId } from "../game/inventory";
import { activeLight, lightFraction } from "../game/lightSource";
import { useLightSpell, useLightSourceSettingsVersion } from "../game/lightSourceStore";
import { itemName } from "../game/itemRules";
import { useInventory } from "../game/inventoryStore";
import { SPELLS } from "../game/spells";
import { t, type Key } from "../i18n";
import { ItemIcon } from "./InventorySlots";
import { formatFuel } from "./LightSlot";
import { fantasyArt } from "./fantasy/fantasyArt";

// A compact HUD pill: the light source in the light slot (or the active light spell) and its remaining burn.
export function LightStatus({ needsSource = false, lit = true }: { needsSource?: boolean; lit?: boolean }) {
  const inventory = useInventory();
  useLightSourceSettingsVersion();
  const spellLight = useLightSpell();
  const slot = handsOf(inventory, lightCrewId)[0];
  const active = activeLight(inventory, spellLight?.remainingMs ?? 0);
  const spell = active?.kind === "spell";
  if (!slot && !needsSource && !spell) return null;
  const fraction = lightFraction(active);
  const low = !!active && fraction <= 0.2;
  const spellName = spell && spellLight ? t(`fantasyUi.spell.${spellLight.spellId}` as Key) : "";
  const name = spell ? spellName : slot ? itemName(slot.item) : "";
  const icon = spell && spellLight ? SPELLS[spellLight.spellId]?.icon : null;
  const detail = active ? formatFuel(active.remainingMs) : slot?.item === "lantern" ? t("inventory.lightNoCandle") : needsSource ? t("inventory.lightNone") : "";
  return (
    <div
      data-hud
      className={`pointer-events-none absolute left-1/2 top-2 z-20 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded border border-neutral-700/80 bg-black/75 px-2 py-1 font-mono text-[10px] text-neutral-200 shadow ${lit ? "" : "opacity-60"}`}
      title={spell ? spellName : t("inventory.lightSlot")}
    >
      {spell && icon && <span className="block h-4 w-4 shrink-0"><img src={fantasyArt(icon)} alt="" className="h-full w-full object-contain" /></span>}
      {!spell && slot && <span className="block h-4 w-4 shrink-0"><ItemIcon item={slot.item} /></span>}
      {(spell || slot) && <span className={`max-w-28 truncate ${spell ? "text-violet-200" : "text-amber-200"}`}>{name}</span>}
      {(spell || slot) && (
        <span className="h-1 w-14 shrink-0 overflow-hidden rounded-sm bg-neutral-700">
          <span className="block h-full rounded-sm" style={{ width: `${Math.round(fraction * 100)}%`, backgroundColor: low ? "#dc2626" : spell ? "#a78bfa" : "#f59e0b" }} />
        </span>
      )}
      <span className="tabular-nums text-neutral-300">{detail}{!lit && (slot || spell) ? ` · ${t("inventory.lightOff")}` : ""}</span>
    </div>
  );
}
