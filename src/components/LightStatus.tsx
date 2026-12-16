import { handsOf, lightCrewId } from "../game/inventory";
import { activeLight, lightFraction } from "../game/lightSource";
import { itemName } from "../game/itemRules";
import { useInventory } from "../game/inventoryStore";
import { t } from "../i18n";
import { ItemIcon } from "./InventorySlots";
import { formatFuel } from "./LightSlot";

// A compact HUD pill: the light source in the light slot and its remaining burn.
export function LightStatus({ needsSource = false, lit = true }: { needsSource?: boolean; lit?: boolean }) {
  const inventory = useInventory();
  const slot = handsOf(inventory, lightCrewId)[0];
  const active = activeLight(inventory);
  if (!slot && !needsSource) return null;
  const fraction = lightFraction(active);
  const low = !!active && fraction <= 0.2;
  const detail = active ? formatFuel(active.remainingMs) : slot?.item === "lantern" ? t("inventory.lightNoCandle") : needsSource ? t("inventory.lightNone") : "";
  return (
    <div
      data-hud
      className={`pointer-events-none absolute left-1/2 top-2 z-20 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded border border-neutral-700/80 bg-black/75 px-2 py-1 font-mono text-[10px] text-neutral-200 shadow ${lit ? "" : "opacity-60"}`}
      title={t("inventory.lightSlot")}
    >
      {slot && <span className="block h-4 w-4 shrink-0"><ItemIcon item={slot.item} /></span>}
      {slot && <span className="max-w-28 truncate text-amber-200">{itemName(slot.item)}</span>}
      {slot && (
        <span className="h-1 w-14 shrink-0 overflow-hidden rounded-sm bg-neutral-700">
          <span className="block h-full rounded-sm" style={{ width: `${Math.round(fraction * 100)}%`, backgroundColor: low ? "#dc2626" : "#f59e0b" }} />
        </span>
      )}
      <span className="tabular-nums text-neutral-300">{detail}{!lit && slot ? ` · ${t("inventory.lightOff")}` : ""}</span>
    </div>
  );
}
