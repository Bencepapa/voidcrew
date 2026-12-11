import { findSearchTarget, type SearchTarget, type SearchTargetKind } from "./targets";

export type OpenForTarget = (id: string, target: SearchTarget) => void | Promise<void>;

// Vite can serve timestamped and plain imports of this module during development.
const openers: Map<SearchTargetKind, OpenForTarget> = import.meta.hot?.data.openers ?? new Map();
if (import.meta.hot) import.meta.hot.data.openers = openers;

export function registerOpener(kind: SearchTargetKind, openForTarget: OpenForTarget): () => void {
  openers.set(kind, openForTarget);
  return () => { if (openers.get(kind) === openForTarget) openers.delete(kind); };
}

export const hasOpener = (kind: SearchTargetKind) => openers.has(kind);

let navigation = 0;
let highlight: Animation | undefined;

export async function navigate(result: string | SearchTarget): Promise<boolean> {
  const target = typeof result === "string" ? findSearchTarget(result) : result;
  const open = target && openers.get(target.kind);
  if (!target || !open || typeof document === "undefined") return false;

  const request = ++navigation;
  await open(target.id, target);

  // Map deletion actions can depend on the shared list loading after the panel opens.
  const mapDeletion = target.id === "mapManager.delete" || target.id === "mapManager.restore";
  for (let frame = 0; frame < (mapDeletion ? 120 : 12); frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    if (request !== navigation) return false;
    const selector = `[data-search-target="${CSS.escape(target.id)}"]`;
    const control = (mapDeletion ? document.querySelector<HTMLElement>(`${selector}:not(:disabled)`) : null)
      ?? document.querySelector<HTMLElement>(selector)
      // (after a few frames: the panel has had time to show the control, if it can)
      ?? (target.fallbackId && frame > 2 ? document.querySelector<HTMLElement>(`[data-search-target="${CSS.escape(target.fallbackId)}"]`) : null);
    if (!control) continue;
    for (let parent = control.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    if (!control.getClientRects().length) continue;

    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (control.hasAttribute("data-search-pick")) control.click();
    control.scrollIntoView({ block: "center", inline: "nearest", behavior: reduceMotion ? "instant" : "smooth" });
    const focus = control.matches(":disabled, [aria-disabled=true]") || control.closest("fieldset[disabled]")
      ? control.closest<HTMLElement>("[tabindex='-1']") ?? control : control;
    focus.focus({ preventScroll: true });
    highlight?.cancel();
    highlight = control.animate(
      [{ outline: "3px solid #fbbf24", outlineOffset: "2px" }, { outline: "3px solid transparent", outlineOffset: "2px" }],
      { duration: 1400, easing: reduceMotion ? "steps(1, end)" : "ease-in" },
    );
    return true;
  }
  return false;
}
