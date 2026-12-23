// How the main menu moves: what is on it swims out before the next thing swims in (the drawing is in mainMenu.css).
import { useCallback, useEffect, useRef, useState } from "react";

/** The way things leave: a list goes left, to make room for its page; the page goes back right. "all": the menu closes. */
export type MenuExit = "left" | "right" | "all";

/** as long as mainMenu.css's way out, its last step included */
export const MENU_OUT_MS = 240;

export const exitTo = (from: string | null, to: string | null): MenuExit => from !== null && to === null ? "right" : "left";

const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** `move(exit, then)` plays the way out, then does `then`. Anything asked for in the meantime is dropped. */
export function useMenuExit() {
  const [exit, setExit] = useState<MenuExit | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const move = useCallback((way: MenuExit, then: () => void) => {
    if (timer.current !== undefined) return;
    setExit(way);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      // (closing, it stays out of sight until the menu itself is gone)
      if (way !== "all") setExit(null);
      then();
    }, still() ? 0 : MENU_OUT_MS);
  }, []);
  const stay = useCallback(() => setExit(null), []);
  return { exit, move, stay };
}
