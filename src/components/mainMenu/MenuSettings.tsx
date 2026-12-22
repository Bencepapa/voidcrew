// The settings as a page of the main menu: the same controls as in the settings window (the saves have their own items).
import { useState } from "react";
import type { WorldId } from "../../game/worlds";
import { t } from "../../i18n";
import type { ViewportSettings } from "../../render/viewport/settings";
import { FantasyGameplayOptions } from "../fantasy/FantasySettings";
import { SettingsAudio, SettingsGameplay, SettingsGraphics } from "../settings/SettingsSections";
import { SETTINGS_TABS, savePlayerSettings } from "../settings/playerSettings";

const TABS = SETTINGS_TABS.filter(name => name !== "saves");

export interface MenuSettingsProps {
  world: WorldId;
  settings: ViewportSettings;
  onSettings: (next: ViewportSettings) => void;
}

export function MenuSettings({ world, settings, onSettings }: MenuSettingsProps) {
  const [tab, setTab] = useState(TABS[0]);
  const set = (patch: Partial<ViewportSettings>) => {
    savePlayerSettings(patch);
    onSettings({ ...settings, ...patch });
  };
  return (
    <>
      <div className="main-menu-tabs">
        {TABS.map(name => (
          <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>{t(`fantasyUi.tab.${name}`)}</button>
        ))}
      </div>
      <div key={tab} className="main-menu-page">
        {tab === "graphics" && <SettingsGraphics settings={settings} set={set} />}
        {tab === "audio" && <SettingsAudio />}
        {tab === "gameplay" && <SettingsGameplay settings={settings} set={set}>{world === "fantasy" && <FantasyGameplayOptions />}</SettingsGameplay>}
      </div>
    </>
  );
}
