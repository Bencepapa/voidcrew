// Which side panels are open in the sliding layouts (Settings → Gameplay → Panels; concept/ui-review/mockup/
// mockup.js openLeft/openRight/closeExtra). "full": both columns always there (nothing to open). "dock": one
// panel always open beside a narrower view (the crew by default). "compact": both closed over a full-width
// view; each slides in on demand and a click on the view closes them. One side at a time - the backpack is the
// exception: it opens beside the crew.
import type { PanelMode } from "../../game/fantasyUiPrefs";
import type { BookMode } from "./fantasyUiState";

export interface Panels {
  left: boolean;
  right: boolean;
  // the docked side (dock), the one opened last
  side: "left" | "right";
}

export const initialPanels = (layout: PanelMode): Panels =>
  layout === "dock" ? { left: false, right: true, side: "right" } : { left: false, right: false, side: "right" };

// a mode button: open the left panel in that mode, or close it when it already shows that mode
export function openLeft(p: Panels, layout: PanelMode, mode: BookMode, shown: BookMode): Panels {
  if (layout === "full") return p;
  if (p.left && mode === shown) return layout === "dock" ? { left: false, right: true, side: "right" } : { ...p, left: false };
  if (mode === "bag" && p.right) return { ...p, left: true };
  return { left: true, right: false, side: "left" };
}

// a crew portrait: open the right panel (the backpack beside it stays)
export function openRight(p: Panels, layout: PanelMode, shown: BookMode): Panels {
  if (layout === "full") return p;
  return p.left && shown === "bag" ? { ...p, right: true } : { left: false, right: true, side: "right" };
}

// a click on the view: compact closes both; dock closes the extra one beside the docked side
export function closeExtra(p: Panels, layout: PanelMode): Panels {
  if (layout === "compact") return p.left || p.right ? { ...p, left: false, right: false } : p;
  if (layout === "dock" && p.left && p.right) return p.side === "right" ? { ...p, left: false } : { ...p, right: false };
  return p;
}
