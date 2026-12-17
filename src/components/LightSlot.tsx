import { handsOf, lightCrewId, lightLoc, locKey } from "../game/inventory";
import { activeLight, lightFraction } from "../game/lightSource";
import { useLightSourceSettingsVersion } from "../game/lightSourceStore";
import { itemName } from "../game/itemRules";
import { useInventory } from "../game/inventoryStore";
import { t } from "../i18n";
import { SlotBox, moveInInventory, type SlotSize } from "./InventorySlots";

export function formatFuel(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// The party's light slot: one light source at a time, its remaining burn bar under it.
export function LightSlot({ skin, size = "md", className = "" }: { skin?: string; size?: SlotSize; className?: string }) {
  const inventory = useInventory();
  useLightSourceSettingsVersion();
  const slot = handsOf(inventory, lightCrewId)[0];
  const active = activeLight(inventory);
  const fraction = lightFraction(active);
  const low = !!active && fraction <= 0.2;
  const name = slot ? itemName(slot.item) : t("inventory.lightEmpty");
  const status = active ? formatFuel(active.remainingMs) : slot?.item === "lantern" ? t("inventory.lightNoCandle") : "";
  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      <SlotBox
        skin={skin}
        slotKey={locKey(lightLoc())}
        slot={slot}
        onMove={moveInInventory}
        size={size}
        title={t("inventory.lightSlot")}
        label={t("inventory.lightShort")}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-[10px]">
          <span className="truncate text-amber-200">{t("inventory.light")}: {name}</span>
          <span className="shrink-0 tabular-nums text-neutral-400">{status}</span>
        </div>
        <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm bg-neutral-800" title={status || name}>
          <div
            className="h-full rounded-sm transition-[width] duration-300"
            style={{ width: `${Math.round(fraction * 100)}%`, backgroundColor: low ? "#dc2626" : "#f59e0b" }}
          />
        </div>
      </div>
    </div>
  );
}
