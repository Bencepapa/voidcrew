import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Backpack, Settings } from "lucide-react";
import type { GameMode } from "../../addons/gameMode";
import { FantasyBackpack } from "../../components/fantasy/FantasyBook";
import { InventoryPanel } from "../../components/InventoryPanel";
import { DragGhost, InfoArea, slotOfKey } from "../../components/InventorySlots";
import { ScifiSettings } from "../../components/settings/ScifiSettings";
import type { SettingsTab } from "../../components/settings/playerSettings";
import { cancelDrag, clearInfo, clearSelection, useInfoSlot } from "../../components/slotDrag";
import { useInventory } from "../../game/inventoryStore";
import { t } from "../../i18n";
import "./adventurePlayHud.css";

const button = "pointer-events-auto absolute grid size-11 place-items-center rounded border border-amber-700/80 bg-neutral-950/95 text-amber-100 hover:bg-neutral-800";

function AdventureFantasyBackpack() {
  const inventory = useInventory();
  const infoKey = useInfoSlot();
  const slot = infoKey ? slotOfKey(inventory, infoKey) : null;
  const height = 144 + Math.ceil(inventory.pack.length / 4) * 74;
  return (
    <div className="adventure-fantasy-pack text-amber-100">
      <div className="relative" style={{ height }}>
        <div className="fui inset-0">
          <FantasyBackpack height={height} />
        </div>
      </div>
      {slot && <div className="px-3 py-2"><InfoArea slot={slot} empty={t("inventory.infoEmpty")} /></div>}
    </div>
  );
}

export function AdventurePlayHud({ world, settings, onSettings, viewBase }: ComponentProps<NonNullable<GameMode["PlayHud"]>>) {
  const [bagOpen, setBagOpen] = useState(false);
  const [tab, setTab] = useState<SettingsTab | null>(null);
  const bagButton = useRef<HTMLButtonElement>(null);
  const closeBag = () => {
    setBagOpen(false);
    bagButton.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!bagOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeBag();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      cancelDrag();
      clearSelection();
      clearInfo();
    };
  }, [bagOpen]);

  const bagLabel = t(bagOpen ? "app.modeCloseBackpack" : "app.modeOpenBackpack");
  const settingsLabel = t("fantasyUi.settings");
  return (
    <div className="pointer-events-none absolute inset-0 z-30" onKeyDown={(event) => {
      if (event.code === "Space") event.stopPropagation();
    }}>
      {bagOpen && (
        <>
          {/* Keep the backdrop mounted through pointer-up so the level gets neither half of the click. */}
          <div className="pointer-events-auto absolute inset-0 touch-manipulation" data-drop-world onClick={closeBag} />
          <aside id="adventure-backpack" aria-label={t("inventory.title")} data-drop-pack
            className="adventure-backpack pointer-events-auto absolute overflow-auto overscroll-contain">
            {world === "fantasy" ? <AdventureFantasyBackpack /> : <InventoryPanel embedded partyDock={null} onClose={closeBag} />}
          </aside>
          <DragGhost />
        </>
      )}
      <button type="button" ref={bagButton} className={`${button} adventure-backpack-button`}
        aria-expanded={bagOpen} aria-controls={bagOpen ? "adventure-backpack" : undefined} aria-label={bagLabel} title={bagLabel}
        onClick={() => bagOpen ? closeBag() : setBagOpen(true)}>
        <Backpack size={23} aria-hidden="true" />
      </button>
      <button type="button" className={`${button} adventure-settings-button`}
        aria-haspopup="dialog" aria-label={settingsLabel} title={settingsLabel}
        onClick={() => { setBagOpen(false); setTab("graphics"); }}>
        <Settings size={22} aria-hidden="true" />
      </button>
      {tab && <ScifiSettings pointAndClick tab={tab} onTab={setTab} onClose={() => setTab(null)}
        settings={settings} onSettings={onSettings} viewBase={viewBase} />}
    </div>
  );
}
