import { useEffect, useState } from "react";
import { holdRendering } from "../../render/renderPause";

// (the title picture and the menu's own opening come first)
const START_MS = 700;

/**
 * Whether the first map is being made ready behind the main menu, so that the game is there once the player has chosen. A little after
 * the menu has come up; the finished map is not drawn (nor heard) until the game begins.
 */
export function useMenuPreload(menu: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const release = holdRendering();
    const timer = window.setTimeout(() => setOn(true), START_MS);
    return () => {
      window.clearTimeout(timer);
      release();
      setOn(false);
    };
  }, [menu]);
  return menu && on;
}
