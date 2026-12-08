// The fantasy screen's open parts for this page (not saved): what the left book shows, and whether the
// Settings window or the Debug panel is open. A small store so App.tsx (the I key, the world pause) and the
// screen's components share it without new App state.
import { useSyncExternalStore } from "react";
import { fantasyUiPrefs, type PanelMode } from "../../game/fantasyUiPrefs";
import { closeExtra, initialPanels, openLeft, openRight, type Panels } from "./fantasyPanels";

export type BookMode = "spells" | "journal" | "bag" | "workshop";

export interface FantasyUiState {
  mode: BookMode;
  settingsOpen: boolean;
  debugOpen: boolean;
  // the sliding layouts' open panels, for the layout they were opened in (another layout starts afresh)
  panels: Panels;
  panelsLayout: PanelMode;
}

let state: FantasyUiState = { mode: "spells", settingsOpen: false, debugOpen: false, panels: initialPanels("full"), panelsLayout: "full" };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const fantasyUiState = (): FantasyUiState => state;
export function setFantasyUiState(patch: Partial<FantasyUiState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}
// the bag button / I key: the backpack, or back to the spells when it is already open
// the panels open now in this layout
export const panelsIn = (layout: PanelMode): Panels => (state.panelsLayout === layout ? state.panels : initialPanels(layout));
const layoutNow = () => fantasyUiPrefs().panels;
// a mode button: that mode in the book (the sliding layouts: the left panel opens, or closes when it shows it already)
export function pickMode(mode: BookMode) {
  const layout = layoutNow();
  setFantasyUiState({ mode, panels: openLeft(panelsIn(layout), layout, mode, state.mode), panelsLayout: layout });
}
// a small portrait (the sliding layouts): the crew panel
export function showCrew() {
  const layout = layoutNow();
  setFantasyUiState({ panels: openRight(panelsIn(layout), layout, state.mode), panelsLayout: layout });
}
// a click on the view (the sliding layouts): the extra panels close
export function closePanels() {
  const layout = layoutNow();
  const now = panelsIn(layout);
  const next = closeExtra(now, layout);
  if (next !== now || state.panelsLayout !== layout) setFantasyUiState({ panels: next, panelsLayout: layout });
}
// the bag button / I key: the backpack, or back to the spells when it is already open (sliding: opens or closes it)
export const toggleBag = () => {
  if (layoutNow() !== "full") return pickMode("bag");
  setFantasyUiState({ mode: state.mode === "bag" ? "spells" : "bag" });
};
export const useFantasyUiState = () => useSyncExternalStore(subscribe, fantasyUiState);
