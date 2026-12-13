import { useRef, useState, type PointerEvent } from "react";

export function SceneTimelineMarker({ label, at, duration, top, movable, select, move }: {
  label: string;
  at: number;
  duration: number;
  top: number;
  movable: boolean;
  select(): void;
  move(time: number): void;
}) {
  const [preview, setPreview] = useState<number>();
  const drag = useRef<{ x: number; width: number; moved: boolean } | null>(null);
  const consumed = useRef(false);
  const endTime = (event: PointerEvent, start: { x: number; width: number }) =>
    Math.max(0, Math.round((at + (event.clientX - start.x) * duration / start.width) / 10) * 10);
  return <button type="button" aria-label={label} title={label}
    className={"absolute h-4 w-4 -translate-x-1/2 rounded-full text-amber-300 hover:bg-amber-400/30 focus-visible:z-10 " + (movable ? "touch-none cursor-ew-resize" : "")}
    style={{ left: `${100 * Math.min(preview ?? at, duration) / duration}%`, top }}
    onPointerDown={event => {
      consumed.current = false;
      if (!movable || event.button !== 0 || !event.isPrimary) return;
      const width = event.currentTarget.parentElement?.getBoundingClientRect().width;
      if (!width) return;
      drag.current = { x: event.clientX, width, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      const start = drag.current;
      if (!start || !start.moved && Math.abs(event.clientX - start.x) < 4) return;
      start.moved = true;
      setPreview(endTime(event, start));
    }}
    onPointerUp={event => {
      const start = drag.current;
      drag.current = null;
      setPreview(undefined);
      if (start?.moved) { consumed.current = true; move(endTime(event, start)); }
    }}
    onLostPointerCapture={() => { drag.current = null; setPreview(undefined); }}
    onClick={event => {
      if (!consumed.current || event.detail === 0) select();
      consumed.current = false;
    }}>●</button>;
}
