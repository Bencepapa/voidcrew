// The fantasy settings window uses the shared player controls in its own game UI.
import { useEffect, useState } from "react";
import { t } from "../../i18n";
import { setFantasyUiPrefs, useFantasyUiPrefs, FANTASY_UI_DEFAULTS, type MobileGui, type PanelMode } from "../../game/fantasyUiPrefs";
import { clearPlayerView, PLAYER_VIEW_KEYS } from "../../game/playerViewPrefs";
import { deviceGraphics } from "../../render/graphics";
import { setMasterVolume, setMuted } from "../../audio/engine";
import { setMusicMuted, setMusicVolume } from "../../audio/mapMusic";
import { setStoredPickupMode } from "../../game/playPrefs";
import type { ViewportSettings } from "../GameViewport";
import { Check, Choice, Slider } from "../settings/settingControls";
import { openMainMenu } from "../mainMenu/mainMenuState";
import { SettingsSaves } from "../settings/SettingsSaves";
import { SettingsAudio, SettingsGameplay, SettingsGraphics } from "../settings/SettingsSections";
import { SETTINGS_TABS, savePlayerSettings, type SettingsTab } from "../settings/playerSettings";
import { setFantasyUiState, useFantasyUiState } from "./fantasyUiState";

export function FantasyGameplayOptions() {
  const prefs = useFantasyUiPrefs();
  return (
    <>
      <Slider label={t("fantasyUi.uiScale")} value={Math.round(prefs.uiScale * 100)} min={60} max={100} step={5} show={(v) => `${v}%`} onChange={(v) => setFantasyUiPrefs({ uiScale: v / 100 })} />
      <Check label={t("fantasyUi.mergeHands")} value={prefs.mergeHands} onChange={(v) => setFantasyUiPrefs({ mergeHands: v })} />
      <Check label={t("fantasyUi.arrows")} value={prefs.arrows} onChange={(v) => setFantasyUiPrefs({ arrows: v })} />
      <Choice<PanelMode> label={t("fantasyUi.panels")} title={t("fantasyUi.panelsHint")} value={prefs.panels}
        options={[["full", t("fantasyUi.panels.full")], ["dock", t("fantasyUi.panels.dock")], ["compact", t("fantasyUi.panels.compact")]]}
        onChange={(v) => setFantasyUiPrefs({ panels: v })} />
      <Choice<MobileGui> label={t("fantasyUi.mobileGui")} value={prefs.mobileGui}
        options={[["auto", t("fantasyUi.mobileGui.auto")], ["on", t("fantasyUi.on")], ["off", t("fantasyUi.off")]]}
        onChange={(v) => setFantasyUiPrefs({ mobileGui: v })} />
    </>
  );
}

export interface FantasySettingsProps {
  stageW: number;
  settings: ViewportSettings;
  onSettings: (next: ViewportSettings) => void;
  // the world's and the map's own values, what Defaults goes back to
  viewBase: ViewportSettings;
  // what the Debug button does (default: close this and open the screen's debug panel)
  onDebug?: () => void;
}

export function FantasySettings({ stageW, settings, onSettings, viewBase, onDebug }: FantasySettingsProps) {
  const focus = useFantasyUiState().settingsFocus;
  const [tab, setTab] = useState<SettingsTab>(() => focus?.tab ?? "graphics");
  useEffect(() => { if (focus) setTab(focus.tab); }, [focus]);
  const close = () => setFantasyUiState({ settingsOpen: false, settingsFocus: null });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  const set = (patch: Partial<ViewportSettings>) => {
    onSettings({ ...settings, ...patch });
    savePlayerSettings(patch);
  };
  const defaults = () => {
    if (tab === "gameplay") {
      setFantasyUiPrefs(FANTASY_UI_DEFAULTS);
      setStoredPickupMode(null);
    }
    if (tab === "audio") {
      setMasterVolume(0.8);
      setMusicVolume(0.7);
      setMuted(false);
      setMusicMuted(false);
      return;
    }
    clearPlayerView();
    const base = Object.fromEntries(PLAYER_VIEW_KEYS.map((k) => [k, viewBase[k]]));
    const device = deviceGraphics();
    onSettings({ ...settings, ...base, ...(tab === "graphics" ? { ...device, viewDistance: device.viewDistanceCap, fisheye: 0 } : {}) });
  };
  const x = (stageW - 1100) / 2;
  return (
    <>
      <div className="fui-shade" onClick={close} />
      <div className="fui-panel fui-window" role="dialog" aria-label={t("fantasyUi.settings")} style={{ left: x, top: 70, width: 1100, height: 940 }}>
        <div className="fui-title">{t("fantasyUi.settings")}</div>
        <button type="button" className="fui-btn fui-close" onClick={close} aria-label={t("dialog.close")}>✕</button>
        <div className="fui-tabs">
          {SETTINGS_TABS.map((name) => (
            <button key={name} type="button" className={`fui-btn${tab === name ? " on" : ""}`} onClick={() => setTab(name)}>
              {t(`fantasyUi.tab.${name}`)}
            </button>
          ))}
        </div>
        <div className="fui-form">
          {tab === "graphics" && <SettingsGraphics settings={settings} set={set} />}
          {tab === "audio" && <SettingsAudio />}
          {tab === "gameplay" && <SettingsGameplay settings={settings} set={set}><FantasyGameplayOptions /></SettingsGameplay>}
          {tab === "saves" && <SettingsSaves world="fantasy" />}
        </div>
        <div className="fui-footer">
          <button type="button" className={`fui-btn${tab === "saves" ? " off" : ""}`} disabled={tab === "saves"} onClick={defaults}>{t("fantasyUi.defaults")}</button>
          {!onDebug && <button type="button" className="fui-btn" onClick={() => { close(); openMainMenu(); }}>{t("menu.title")}</button>}
          <button type="button" className="fui-btn" onClick={onDebug ?? (() => setFantasyUiState({ settingsOpen: false, settingsFocus: null, debugOpen: true }))}>{t("fantasyUi.debug")}</button>
          <button type="button" className="fui-btn on" onClick={close}>{t("fantasyUi.done")}</button>
        </div>
      </div>
    </>
  );
}
