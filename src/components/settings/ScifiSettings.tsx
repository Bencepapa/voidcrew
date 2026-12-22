import { useLayoutEffect, useRef } from "react";
import { Settings, X } from "lucide-react";
import { t } from "../../i18n";
import { searchAnchor } from "../../search/searchAnchor";
import { clearPlayerView, PLAYER_VIEW_KEYS, type PlayerViewKey } from "../../game/playerViewPrefs";
import { setStoredPickupMode } from "../../game/playPrefs";
import { deviceGraphics } from "../../render/graphics";
import type { ViewportSettings } from "../../render/viewport/settings";
import { getSoundSettings, setHrtf, setMasterVolume, setMuted, setRearStrength, setReverbAmount, setReverbOn } from "../../audio/engine";
import { DEFAULT_REAR_STRENGTH } from "../../audio/rear";
import { DEFAULT_REVERB_AMOUNT } from "../../audio/roomMix";
import { setMusicMuted, setMusicVolume } from "../../audio/mapMusic";
import { SETTINGS_TABS, savePlayerSettings, type SettingsTab } from "./playerSettings";
import { activeWorld } from "../../game/worlds";
import { openMainMenu } from "../mainMenu/mainMenuState";
import { SettingsSaves } from "./SettingsSaves";
import { SettingsAudio, SettingsGameplay, SettingsGraphics } from "./SettingsSections";
import "./scifiSettings.css";

const TAB_ANCHORS = {
  graphics: searchAnchor("playerSettings.graphics.tab"),
  audio: searchAnchor("playerSettings.audio.tab"),
  gameplay: searchAnchor("playerSettings.gameplay.tab"),
  saves: searchAnchor("playerSettings.saves.tab"),
};
const GAMEPLAY_KEYS: readonly PlayerViewKey[] = ["gridMovement", "aimMiniGame", "moveDurationMs"];
const GRAPHICS_KEYS = PLAYER_VIEW_KEYS.filter(key => !GAMEPLAY_KEYS.includes(key));
const ADVENTURE_GRAPHICS_KEYS = GRAPHICS_KEYS.filter(key => key !== "fov" && key !== "playerBob" && key !== "viewDistance");
const BUTTON = "inline-flex min-h-9 items-center justify-center gap-2 rounded-sm border border-neutral-700 bg-neutral-900 px-3 text-sm text-neutral-200 hover:bg-neutral-800";

export function ScifiSettingsButton({ onClick, compact }: { onClick: () => void; compact?: boolean }) {
  const label = t("fantasyUi.settings");
  return (
    <button type="button" className={compact ? `${BUTTON} w-9 !px-0` : BUTTON}
      {...searchAnchor("setting.editor.gameSettings")} aria-label={label} title={compact ? label : undefined} onClick={onClick}>
      <Settings size={15} aria-hidden="true" />
      {!compact && label}
    </button>
  );
}

interface Props {
  tab: SettingsTab;
  onTab: (tab: SettingsTab) => void;
  onClose: () => void;
  settings: ViewportSettings;
  onSettings: (next: ViewportSettings) => void;
  viewBase: ViewportSettings;
  pointAndClick?: boolean;
}

export function ScifiSettings({ tab, onTab, onClose, settings, onSettings, viewBase, pointAndClick }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  function set(patch: Partial<ViewportSettings>) {
    savePlayerSettings(patch);
    onSettings({ ...settings, ...patch });
  }

  function defaults() {
    if (tab === "audio") {
      setMasterVolume(0.8);
      setMusicVolume(0.7);
      setMuted(false);
      setMusicMuted(false);
      setReverbOn(true);
      setReverbAmount(DEFAULT_REVERB_AMOUNT);
      setRearStrength(DEFAULT_REAR_STRENGTH);
      if (getSoundSettings().hrtf) setHrtf(false);
      return;
    }

    const keys = tab === "graphics" ? (pointAndClick ? ADVENTURE_GRAPHICS_KEYS : GRAPHICS_KEYS)
      : pointAndClick ? [] : GAMEPLAY_KEYS;
    clearPlayerView(keys);
    const base = Object.fromEntries(keys.map(key => [key, viewBase[key]]));
    const device = deviceGraphics();
    if (tab === "gameplay") setStoredPickupMode(null);
    onSettings({ ...settings, ...base, ...(tab === "graphics" ? device : {}),
      ...(tab === "graphics" && !pointAndClick ? { viewDistance: device.viewDistanceCap, fisheye: 0 } : {}) });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="scifi-settings-title"
      className="scifi-settings pointer-events-auto fixed inset-0 m-auto max-h-[85dvh] w-[min(38rem,calc(100%-1rem))] open:flex flex-col rounded-sm border border-neutral-600 bg-neutral-950 text-neutral-100 shadow-2xl backdrop:bg-black/70"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
    >
      <header className="flex items-center justify-between border-b border-neutral-800 px-4 py-2">
        <h2 id="scifi-settings-title" className="flex items-center gap-2 font-semibold">
          <Settings size={16} aria-hidden="true" />
          {t("fantasyUi.settings")}
        </h2>
        <button type="button" {...searchAnchor("playerSettings.window.close")} className={BUTTON} aria-label={t("dialog.close")} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </header>
      <nav className="flex flex-wrap gap-1 border-b border-neutral-800 px-4 py-2">
        {SETTINGS_TABS.map(name => (
          <button key={name} type="button" {...TAB_ANCHORS[name]} aria-pressed={tab === name}
            className={`${BUTTON} aria-pressed:border-cyan-600 aria-pressed:text-cyan-200`} onClick={() => onTab(name)}>
            {t(`fantasyUi.tab.${name}`)}
          </button>
        ))}
      </nav>
      <div key={tab} className="min-h-0 overflow-y-auto px-4 py-2">
        {tab === "graphics" && <SettingsGraphics settings={settings} set={set} pointAndClick={pointAndClick} />}
        {tab === "audio" && <SettingsAudio />}
        {tab === "gameplay" && <SettingsGameplay settings={settings} set={set} pointAndClick={pointAndClick} />}
        {tab === "saves" && <SettingsSaves world={activeWorld()} />}
      </div>
      <footer className="flex justify-between gap-2 border-t border-neutral-800 px-4 py-2">
        <button type="button" {...searchAnchor("playerSettings.window.defaults")} className={`${BUTTON} disabled:opacity-40`} disabled={tab === "saves"} onClick={defaults}>{t("fantasyUi.defaults")}</button>
        <button type="button" {...searchAnchor("playerSettings.window.mainMenu")} className={BUTTON} onClick={() => { onClose(); openMainMenu(); }}>{t("menu.title")}</button>
        <button type="button" {...searchAnchor("playerSettings.window.done")} className={`${BUTTON} border-cyan-600 text-cyan-200`} onClick={onClose}>{t("fantasyUi.done")}</button>
      </footer>
    </dialog>
  );
}
