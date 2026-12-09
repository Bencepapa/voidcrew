import { useRef, type MouseEvent, type PointerEvent } from "react";

// A right click or a long press (half a second without moving) "describes" a thing instead of using it:
// spread `handlers` on the button and let its click return when `consumed()` says the press was a long one.
export function usePressInfo(onInfo: () => void) {
  const timer = useRef<{ id: number; x: number; y: number } | null>(null);
  const long = useRef(false);
  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current.id);
    timer.current = null;
  };
  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      long.current = false;
      stop();
      timer.current = { x: e.clientX, y: e.clientY, id: window.setTimeout(() => { long.current = true; timer.current = null; onInfo(); }, 500) };
    },
    onPointerMove: (e: PointerEvent) => {
      const t = timer.current;
      if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8) stop();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      onInfo();
    },
  };
  // true once for the click that ends a long press
  const consumed = () => {
    const was = long.current;
    long.current = false;
    return was;
  };
  return { handlers, consumed };
}
