// The map editor's top left corner on a fantasy map (concept/fantasy-ui-implementation-plan.md §1.1): the gear and the
// map's name, as on the game screen. The gear opens the same Settings window (the editor keeps its old panels, so it
// is drawn here over the whole window, scaled as on the game screen); its Debug button opens the editor's debug panel.
import type { ViewportSettings } from "../GameViewport";
import { t } from "../../i18n";
import { fantasyLayout } from "./fantasyLayout";
import { fantasyArt } from "./fantasyArt";
import { FantasySettings } from "./FantasySettings";
import { setFantasyUiState, useFantasyUiState } from "./fantasyUiState";
import { useWindowSize } from "./useWindowSize";
import "./fantasy.css";

export function FantasyEditorCorner({ title, settings, onSettings, viewBase, onDebug }: {
  title: string;
  settings: ViewportSettings;
  onSettings: (next: ViewportSettings) => void;
  viewBase: ViewportSettings;
  onDebug: () => void;
}) {
  const open = useFantasyUiState().settingsOpen;
  const win = useWindowSize();
  const l = fantasyLayout({ winW: win.w, winH: win.h, arrows: false });
  return (
    <div className="flex shrink-0 items-center gap-2">
      <button type="button" className="h-9 w-9 shrink-0 rounded-sm hover:brightness-125" title={t("fantasyUi.settings")} aria-label={t("fantasyUi.settings")}
        onClick={() => setFantasyUiState({ settingsOpen: true })}>
        <img src={fantasyArt("s3-10")} alt="" className="h-full w-full object-contain" />
      </button>
      <span className="min-w-0 truncate text-xs text-amber-200" title={title}>{title}</span>
      {open && (
        <div className="fui-root fixed inset-0 z-[80]" style={{ background: "none" }}>
          <div className="fui" style={{ zoom: l.scale, width: l.stageW, height: l.stageH }}>
            <FantasySettings stageW={l.stageW} settings={settings} onSettings={onSettings} viewBase={viewBase}
              onDebug={() => {
                setFantasyUiState({ settingsOpen: false, settingsFocus: null });
                onDebug();
              }} />
          </div>
        </div>
      )}
    </div>
  );
}
