// Whether the main menu is open over the game (at the start of a page it is there by itself, see App's phase).
import { useEffect, useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();
const set = (next: boolean) => {
  open = next;
  for (const listener of listeners) listener();
};
export const openMainMenu = () => set(true);
export const closeMainMenu = () => set(false);
export const useMainMenuOpen = () => useSyncExternalStore(listener => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}, () => open);

/** Escape opens it while nothing else is on (`free`); what is open over the view keeps its own Escape. */
export function useMainMenuKey(free: boolean) {
  useEffect(() => {
    if (!free) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || document.querySelector('[role="dialog"], dialog[open], .fui-sheetbox')) return;
      openMainMenu();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [free]);
}
