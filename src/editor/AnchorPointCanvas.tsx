import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { AttachmentGrip } from "../game/actorAttachments";
import { clamp } from "../game/propAttachments";

const padding = 32;

export function drawAnchor(ctx: CanvasRenderingContext2D, point: AttachmentGrip, w: number, h: number, color: string, radius = 4) {
  const x = point.u * w;
  const y = (1 - point.v) * h;
  ctx.fillStyle = color;
  ctx.strokeStyle = "#141414";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
}

function handle(point: AttachmentGrip, w: number, h: number) {
  const angle = (point.angle ?? 0) * Math.PI / 180;
  return [point.u * w + Math.cos(angle) * 26, (1 - point.v) * h - Math.sin(angle) * 26];
}

export function AnchorPointCanvas({ width, height, point, draw, label, disabled, onChange, onKeyDown }: {
  width: number;
  height: number;
  point?: AttachmentGrip;
  draw: (ctx: CanvasRenderingContext2D) => void;
  label: string;
  disabled?: boolean;
  onChange: (point: AttachmentGrip) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLCanvasElement>) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<number | null>(null);
  const [drag, setDrag] = useState<AttachmentGrip>();
  const shown = drag ?? point;
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#171717";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.translate(padding, padding);
    ctx.fillStyle = "#262626";
    ctx.fillRect(0, 0, width, height);
    draw(ctx);
    if (shown) {
      const [x, y] = handle(shown, width, height);
      ctx.strokeStyle = "#fcd34d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(shown.u * width, (1 - shown.v) * height);
      ctx.lineTo(x, y);
      ctx.stroke();
      drawAnchor(ctx, { u: x / width, v: 1 - y / height }, width, height, "#fcd34d");
      drawAnchor(ctx, shown, width, height, "#5eead4");
    }
    ctx.restore();
  }, [draw, shown, width, height]);

  function position(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      (event.clientX - rect.left) / rect.width * (width + 2 * padding) - padding,
      (event.clientY - rect.top) / rect.height * (height + 2 * padding) - padding,
    ];
  }

  function direction(event: PointerEvent<HTMLCanvasElement>) {
    if (!point) return;
    const [x, y] = position(event);
    const dx = x - point.u * width;
    const dy = (1 - point.v) * height - y;
    if (Math.hypot(dx, dy) < 1) return point;
    return { ...point, angle: Math.round(Math.atan2(dy, dx) * 180 / Math.PI) };
  }

  return <canvas ref={canvas} width={width + 2 * padding} height={height + 2 * padding} aria-label={label} aria-disabled={disabled}
    tabIndex={disabled ? -1 : 0} className={`h-auto max-w-full self-start rounded outline-offset-2 ${disabled ? "" : "cursor-crosshair touch-none"}`}
    onPointerDown={event => {
      if (disabled || event.button !== 0 || pointer.current !== null) return;
      event.currentTarget.focus({ preventScroll: true });
      const [x, y] = position(event);
      if (point) {
        const [hx, hy] = handle(point, width, height);
        const rect = event.currentTarget.getBoundingClientRect();
        if (Math.hypot((hx - x) * rect.width / (width + 2 * padding), (hy - y) * rect.height / (height + 2 * padding)) <= 9) {
          pointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDrag(point);
          return;
        }
      }
      if (x >= 0 && x <= width && y >= 0 && y <= height) {
        onChange({ ...point, u: clamp(x / width, 0, 1), v: clamp(1 - y / height, 0, 1) });
      }
    }}
    onPointerMove={event => {
      if (!disabled && pointer.current === event.pointerId) setDrag(direction(event));
    }}
    onPointerUp={event => {
      if (pointer.current !== event.pointerId) return;
      const next = direction(event);
      pointer.current = null;
      setDrag(undefined);
      if (!disabled && next) onChange(next);
    }}
    onLostPointerCapture={() => { pointer.current = null; setDrag(undefined); }}
    onKeyDown={event => {
      if (disabled) return;
      onKeyDown?.(event);
      const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy = Number(event.key === "ArrowUp") - Number(event.key === "ArrowDown");
      if (!event.defaultPrevented && point && (dx || dy)) {
        event.preventDefault();
        const step = event.shiftKey ? .05 : .01;
        onChange({ ...point, u: clamp(point.u + dx * step, 0, 1), v: clamp(point.v + dy * step, 0, 1) });
      }
    }}/>
}
