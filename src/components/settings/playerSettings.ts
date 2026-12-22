import { PLAYER_VIEW_KEYS, savePlayerView, type PlayerView } from "../../game/playerViewPrefs";
import type { ViewportSettings } from "../../render/viewport/settings";

export const SETTINGS_TABS = ["graphics", "audio", "gameplay", "saves"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export function savePlayerSettings(patch: Partial<ViewportSettings>) {
  const player = Object.fromEntries(PLAYER_VIEW_KEYS.filter(key => key in patch).map(key => [key, patch[key]])) as PlayerView;
  if (Object.keys(player).length) savePlayerView(player);
}
