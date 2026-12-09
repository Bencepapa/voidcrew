// The fantasy game screen's own choices, kept in this browser (localStorage, guarded: without storage a
// choice lasts for the page). Changed in the fantasy Settings window (Gameplay tab).
import { useSyncExternalStore } from "react";

export type PanelMode = "full" | "dock" | "compact";
export type MobileGui = "auto" | "on" | "off";

export interface FantasyUiPrefs {
  arrows: boolean; // the movement arrows (off: context buttons under the view, the log bottom right)
  floatArrows: boolean; // arrows floating over the view while the right panel is closed (dock / compact)
  panels: PanelMode;
  mobileGui: MobileGui; // larger labels
  uiScale: number; // how big the whole interface is (1: fitted to the window; less: smaller, the 3D view bigger)
  mergeHands: boolean; // a two-handed weapon shown in one wide hand box (off: in both boxes)
}

export const FANTASY_UI_DEFAULTS: FantasyUiPrefs = { arrows: false, floatArrows: true, panels: "full", mobileGui: "auto", mergeHands: true, uiScale: 1 };
export const FANTASY_UI_KEY = "voidcrew-fantasy-ui";

// a stored value, each field checked on its own (unknown or broken: the default)
export function parseFantasyUiPrefs(raw: string | null): FantasyUiPrefs {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
  } catch {
    /* broken: defaults */
  }
  const bool = (key: "arrows" | "floatArrows" | "mergeHands") => (typeof data[key] === "boolean" ? (data[key] as boolean) : FANTASY_UI_DEFAULTS[key]);
  return {
    arrows: bool("arrows"),
    floatArrows: bool("floatArrows"),
    mergeHands: bool("mergeHands"),
    uiScale: typeof data.uiScale === "number" && Number.isFinite(data.uiScale) ? Math.min(1, Math.max(0.6, data.uiScale)) : FANTASY_UI_DEFAULTS.uiScale,
    panels: data.panels === "dock" || data.panels === "compact" || data.panels === "full" ? data.panels : FANTASY_UI_DEFAULTS.panels,
    mobileGui: data.mobileGui === "on" || data.mobileGui === "off" || data.mobileGui === "auto" ? data.mobileGui : FANTASY_UI_DEFAULTS.mobileGui,
  };
}

export interface ScreenInfo { coarse: boolean; width: number; height: number }
// "auto": on a touch screen or a small window
export function resolveMobileGui(pref: MobileGui, screen: ScreenInfo): boolean {
  if (pref !== "auto") return pref === "on";
  return screen.coarse || Math.max(screen.width, screen.height) < 1000 || screen.height < 540;
}

const hasWindow = typeof window !== "undefined";
function read(): string | null {
  try {
    return window.localStorage.getItem(FANTASY_UI_KEY);
  } catch {
    return null;
  }
}
let current: FantasyUiPrefs = hasWindow ? parseFantasyUiPrefs(read()) : FANTASY_UI_DEFAULTS;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const fantasyUiPrefs = (): FantasyUiPrefs => current;
export function setFantasyUiPrefs(patch: Partial<FantasyUiPrefs>) {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(FANTASY_UI_KEY, JSON.stringify({ v: 1, ...current }));
  } catch {
    /* storage unavailable: the choice lasts for this page */
  }
  for (const listener of listeners) listener();
}
export const useFantasyUiPrefs = () => useSyncExternalStore(subscribe, fantasyUiPrefs);
