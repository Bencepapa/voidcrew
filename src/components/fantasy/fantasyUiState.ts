// The fantasy screen's open parts for this page (not saved): what the left book shows, and whether the
// Settings window or the Debug panel is open. A small store so App.tsx (the I key, the world pause) and the
// screen's components share it without new App state.
import { useSyncExternalStore } from "react";

export type BookMode = "spells" | "journal" | "bag" | "workshop";

export interface FantasyUiState {
  mode: BookMode;
  settingsOpen: boolean;
  debugOpen: boolean;
}

let state: FantasyUiState = { mode: "spells", settingsOpen: false, debugOpen: false };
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
export const toggleBag = () => setFantasyUiState({ mode: state.mode === "bag" ? "spells" : "bag" });
export const useFantasyUiState = () => useSyncExternalStore(subscribe, fantasyUiState);
