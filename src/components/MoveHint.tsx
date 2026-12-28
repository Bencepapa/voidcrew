import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import "./moveHint.css";

// shown once in a page's life: a new game loads the page again
let learned = false;

const KEYS: [label: string, column: number, row: number][][] = [
  [["W", 2, 1], ["A", 1, 2], ["S", 2, 2], ["D", 3, 2]],
  [["↑", 2, 1], ["←", 1, 2], ["↓", 2, 2], ["→", 3, 2]],
];

// How to step forward, shown when the story first hands the party over (the interface still hidden): on a touch
// screen a finger swiping up, else the WASD and arrow keys with the forward ones pressed. It goes with the first step.
export function MoveHint({ cell }: { cell: string }) {
  const start = useRef(cell);
  const [gone, setGone] = useState(learned);
  const [touch, setTouch] = useState(() => matchMedia("(pointer: coarse)").matches);
  const moved = cell !== start.current;
  useEffect(() => {
    if (!moved || gone) return;
    learned = true;
    const timer = window.setTimeout(() => setGone(true), 500); // (the fade in moveHint.css)
    return () => window.clearTimeout(timer);
  }, [moved, gone]);
  // a device with both: the hint follows the one in use
  useEffect(() => {
    if (gone) return;
    const onPointer = (e: PointerEvent) => setTouch(e.pointerType === "touch");
    const onKey = () => setTouch(false);
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [gone]);
  if (gone) return null;
  return (
    <div className={`move-hint${moved ? " leaving" : ""}`} role="status">
      {touch ? (
        <div className="move-hint-swipe" aria-hidden="true">
          <span className="move-hint-trail" />
          <svg className="move-hint-finger" viewBox="0 0 64 88">
            <path d="M24 46V12a7 7 0 0 1 14 0v24l15 4c5 1.5 8 5 7 10l-3 18c-1 7-6 12-13 12H33c-5 0-9-2-12-6L6 56c-3-4 2-10 8-7z" />
          </svg>
        </div>
      ) : (
        <div className="move-hint-keys" aria-hidden="true">
          {KEYS.map((group, i) => (
            <div key={i} className="move-hint-group">
              {group.map(([label, gridColumn, gridRow]) => (
                <kbd key={label} className={gridRow === 1 ? "forward" : undefined} style={{ gridColumn, gridRow }}>{label}</kbd>
              ))}
            </div>
          ))}
        </div>
      )}
      <p>{t(touch ? "fantasyUi.moveHint.touch" : "fantasyUi.moveHint.keys")}</p>
    </div>
  );
}
