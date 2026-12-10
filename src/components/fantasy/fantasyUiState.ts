// The fantasy screen's open parts for this page (not saved): what the left book shows, and whether the
// Settings window or the Debug panel is open. A small store so App.tsx (the I key, the world pause) and the
// screen's components share it without new App state.
import { useSyncExternalStore } from "react";
import type { SettingsTab } from "../settings/playerSettings";
import { fantasyUiPrefs, type PanelMode } from "../../game/fantasyUiPrefs";
import { closeExtra, initialPanels, openLeft, openRight, type Panels } from "./fantasyPanels";

export type BookMode = "spells" | "journal" | "bag" | "workshop";

export interface FantasyUiState {
  mode: BookMode;
  settingsOpen: boolean;
  // the tab and Advanced group the search opens the Settings window at (null: the usual first tab)
  settingsFocus: { tab: SettingsTab } | null;
  debugOpen: boolean;
  // the sliding layouts' open panels, for the layout they were opened in (another layout starts afresh)
  panels: Panels;
  panelsLayout: PanelMode;
  // a shop is open (ShopPanel draws itself beside the backpack, into the screen's shop box)
  shopOpen: boolean;
  // the spell whose sheet is open (a right click or a long press on it in the book)
  spellSheet: string | null;
  // ...pinned (a right click or a long press): it stays until a click anywhere, else it follows the hover
  spellPinned: boolean;
  // every panel hidden: only the 3D view and a small button to bring them back
  uiHidden: boolean;
}

let state: FantasyUiState = { mode: "spells", settingsOpen: false, settingsFocus: null, debugOpen: false, panels: initialPanels("full"), panelsLayout: "full", shopOpen: false, spellSheet: null, spellPinned: false, uiHidden: false };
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
// that mode in the book, opening the left panel but never closing it (a shop shows the backpack)
export function showMode(mode: BookMode) {
  const layout = layoutNow();
  const now = panelsIn(layout);
  if (state.mode === mode && (layout === "full" || now.left)) return;
  setFantasyUiState({ mode, panels: openLeft({ ...now, left: false }, layout, mode, state.mode), panelsLayout: layout });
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

// the fantasy screen's shop box (beside the backpack): ShopPanel draws itself there while the screen is up
let shopHost: HTMLElement | null = null;
const hostListeners = new Set<() => void>();
export function setShopHost(el: HTMLElement | null) {
  if (shopHost === el) return;
  shopHost = el;
  for (const listener of hostListeners) listener();
}
export const useShopHost = () =>
  useSyncExternalStore((l) => {
    hostListeners.add(l);
    return () => void hostListeners.delete(l);
  }, () => shopHost);

// a world item grabbed in the 3D view: the backpack opens meanwhile (to drop it in), and what was open comes back after
let beforeDrag: Pick<FantasyUiState, "mode" | "panels" | "panelsLayout"> | null = null;
export function openBagForDrag() {
  if (beforeDrag) return;
  beforeDrag = { mode: state.mode, panels: state.panels, panelsLayout: state.panelsLayout };
  showMode("bag");
}
export function restoreAfterDrag() {
  if (!beforeDrag) return;
  const back = beforeDrag;
  beforeDrag = null;
  setFantasyUiState(back);
}