// The game's Settings window over the map editor on a fantasy map (concept/fantasy-ui-implementation-plan.md §1.1),
// opened from the editor's File menu. The editor keeps its old panels, so it is drawn here over the whole window,
// scaled as on the game screen; its Debug button opens the editor's debug panel.
import type { ViewportSettings } from "../GameViewport";
import { fantasyLayout } from "./fantasyLayout";
import { FantasySettings } from "./FantasySettings";
import { setFantasyUiState, useFantasyUiState } from "./fantasyUiState";
import { useWindowSize } from "./useWindowSize";
import "./fantasy.css";

export function FantasyEditorSettings({ settings, onSettings, viewBase, onDebug }: {
  settings: ViewportSettings;
  onSettings: (next: ViewportSettings) => void;
  viewBase: ViewportSettings;
  onDebug: () => void;
}) {
  const open = useFantasyUiState().settingsOpen;
  const win = useWindowSize();
  if (!open) return null;
  const l = fantasyLayout({ winW: win.w, winH: win.h, arrows: false });
  return (
    <div className="fui-root fixed inset-0 z-[80]" style={{ background: "none" }}>
      <div className="fui" style={{ zoom: l.scale, width: l.stageW, height: l.stageH }}>
        <FantasySettings stageW={l.stageW} settings={settings} onSettings={onSettings} viewBase={viewBase}
          onDebug={() => {
            setFantasyUiState({ settingsOpen: false, settingsFocus: null });
            onDebug();
          }} />
      </div>
    </div>
  );
}
