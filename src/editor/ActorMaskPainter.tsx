import { useEffect, useMemo, useRef, useState } from "react";
import { MASK_CHANNEL, paintBrush, type BrushShape } from "../game/actorMask";
import type { ActorAttachment, ActorAttachmentOffsets, ActorSocket } from "../game/actorAttachments";
import type { ActorSheetLayout } from "../game/actorSheets";
import { loadPictures, paintFitted } from "./actorFitting";
import type { AnchorCell } from "./actorAnchorEdits";
import { attachmentButton, attachmentField, attachmentLabel as label } from "./attachmentEditorLabels";
import { SheetViewport } from "./SheetViewport";
import type { ActorMask } from "./useActorMask";

const COLORS = ["#ff3b3b", "#35d04a", "#3b82ff"];
const SOCKETS = ["handR", "handL", "head"] as const;
const UNDO = 50;

export function ActorMaskPainter({ image, layout, alignment, cell, onCell, sockets, attachments, worldHeight, actorScale, mask, onMask }: {
  image: HTMLImageElement;
  layout: ActorSheetLayout & { cellAspect: number };
  alignment: ActorAttachmentOffsets;
  cell: AnchorCell;
  onCell: (cell: AnchorCell) => void;
  sockets: readonly ActorSocket[];
  attachments: readonly ActorAttachment[];
  worldHeight: number;
  actorScale: number;
  mask: ActorMask;
  onMask?: (mask: Blob | null) => void;
}) {
  const [socket, setSocket] = useState<typeof SOCKETS[number]>("handR");
  const [shape, setShape] = useState<BrushShape>("round");
  const [size, setSize] = useState(8);
  const [erase, setErase] = useState(false);
  const [show, setShow] = useState(true);
  const [pointer, setPointer] = useState<[number, number] | null>(null);
  const [undo, setUndo] = useState<{ x: number; y: number; pixels: ImageData }[]>([]);
  const [loaded, setLoaded] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pictures = useRef(new Map<string, HTMLImageElement>());
  const stroke = useRef<{ value: number; at: [number, number] } | null>(null);
  const arts = useMemo(() => loadPictures(attachments, pictures.current), [attachments]);
  const cellW = Math.round(image.width / layout.cols), cellH = Math.round(image.height / layout.rows);
  const rect = { x: cell.col * cellW, y: cell.row * cellH, w: cellW, h: cellH };
  // canvas pixels a sheet pixel
  const zoom = Math.max(1, Math.ceil(512 / Math.max(cellW, cellH)));

  useEffect(() => {
    for (const { picture } of arts.values()) if (!picture.complete) picture.addEventListener("load", () => setLoaded(n => n + 1), { once: true });
  }, [arts]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const w = cellW * zoom, h = cellH * zoom;
    ctx.fillStyle = "#262626";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    paintFitted(ctx, {
      image, layout, alignment, sockets, attachments, arts, mask, actorScale,
      frame: { col: cell.col, row: cell.row, mirror: false, onCeiling: false },
      // (the quad's own aspect, stretched to the cell's pixels)
      parent: { w: worldHeight * cellW / cellH, h: worldHeight },
      // (the figure stays put in the view, its pixels under the pointer)
      centre: [w / 2, h / 2], w, h,
    });
    if (show) {
      const pixels = mask.canvas.getContext("2d")!.getImageData(rect.x, rect.y, rect.w, rect.h).data;
      for (let channel = 0; channel < 3; channel++) {
        ctx.fillStyle = COLORS[channel];
        ctx.globalAlpha = channel === MASK_CHANNEL[socket] ? 0.55 : 0.25;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + channel] > 127) ctx.fillRect((i / 4 % rect.w) * zoom, Math.floor(i / 4 / rect.w) * zoom, zoom, zoom);
        }
      }
      ctx.globalAlpha = 1;
    }
    if (pointer && onMask) {
      const [x, y] = pointer;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (shape === "round") ctx.arc(x * zoom, y * zoom, size / 2 * zoom, 0, Math.PI * 2);
      else ctx.rect((x - size / 2) * zoom, (y - size / 2) * zoom, size * zoom, size * zoom);
      ctx.stroke();
    }
  }, [image, layout, alignment, cell, sockets, attachments, arts, mask, worldHeight, actorScale, show, socket, pointer, shape, size, loaded, onMask]);

  const at = (event: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - bounds.left) / bounds.width * cellW, (event.clientY - bounds.top) / bounds.height * cellH];
  };
  const context = () => mask.canvas.getContext("2d")!;
  function dab([x, y]: [number, number], value: number) {
    const ctx = context();
    const pixels = ctx.getImageData(rect.x, rect.y, rect.w, rect.h);
    paintBrush(pixels.data, rect.w, { x: 0, y: 0, w: rect.w, h: rect.h }, x, y, size, shape, MASK_CHANNEL[socket], value);
    ctx.putImageData(pixels, rect.x, rect.y);
  }
  function remember() {
    const step = { x: rect.x, y: rect.y, pixels: context().getImageData(rect.x, rect.y, rect.w, rect.h) };
    setUndo(steps => [...steps.slice(1 - UNDO), step]);
  }
  function save() {
    mask.changed();
    void mask.blob().then(onMask);
  }
  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onMask || (event.button !== 0 && event.button !== 2)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = at(event);
    const value = erase || event.button === 2 ? 0 : 255;
    remember();
    stroke.current = { value, at: point };
    dab(point, value);
    mask.changed();
    setPointer(point);
  };
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = at(event);
    setPointer(point);
    const held = stroke.current;
    if (!held) return;
    // (a fast drag leaves no gaps)
    const steps = Math.max(1, Math.ceil(Math.hypot(point[0] - held.at[0], point[1] - held.at[1]) / Math.max(1, size / 3)));
    for (let i = 1; i <= steps; i++) {
      dab([held.at[0] + (point[0] - held.at[0]) * i / steps, held.at[1] + (point[1] - held.at[1]) * i / steps], held.value);
    }
    held.at = point;
    mask.changed();
  };
  const up = () => {
    if (!stroke.current) return;
    stroke.current = null;
    save();
  };
  function stepBack() {
    const step = undo[undo.length - 1];
    if (!step) return;
    context().putImageData(step.pixels, step.x, step.y);
    setUndo(undo.slice(0, -1));
    save();
  }
  function clearFrame() {
    remember();
    context().fillStyle = "#000";
    context().fillRect(rect.x, rect.y, rect.w, rect.h);
    save();
  }

  const pick = (key: "col" | "row", count: number) => <select aria-label={label("maskFrame")} className={attachmentField} value={cell[key]}
    onChange={event => onCell({ ...cell, [key]: +event.target.value })}>
    {Array.from({ length: count }, (_, i) => <option key={i} value={i}>{(key === "col" ? "↔ " : "↕ ") + (i + 1)}</option>)}
  </select>;

  return <fieldset className="space-y-2 rounded border border-neutral-700 p-2">
    <legend className="px-1 font-semibold">{label("mask")}</legend>
    <p className="text-neutral-400">{label("maskHint")} {label("maskSliced")}</p>
    <div className="flex flex-wrap items-center gap-3">
      <span>{label("maskFrame")} {pick("col", layout.cols)} {pick("row", layout.rows)}</span>
      {SOCKETS.map(id => <label key={id} className="flex items-center gap-1" style={{ color: COLORS[MASK_CHANNEL[id]] }}>
        <input type="radio" checked={socket === id} onChange={() => setSocket(id)}/>{label(id)}
      </label>)}
      <label>{label("brush")} <select className={attachmentField} value={shape} onChange={event => setShape(event.target.value as BrushShape)}>
        <option value="round">{label("round")}</option><option value="square">{label("square")}</option>
      </select></label>
      <label className="flex items-center gap-2">{label("size")} <input type="range" min={1} max={48} value={size}
        onChange={event => setSize(+event.target.value)}/> {size} px</label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={erase} onChange={event => setErase(event.target.checked)}/>{label("erase")}</label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)}/>{label("showMask")}</label>
      <button type="button" className={attachmentButton} disabled={!undo.length || !onMask} onClick={stepBack}>{label("undo")}</button>
      <button type="button" className={attachmentButton} disabled={!onMask} onClick={clearFrame}>{label("clearFrame")}</button>
    </div>
    <SheetViewport height="max(18rem, 55vh)"><canvas ref={canvas} width={cellW * zoom} height={cellH * zoom} className="cursor-crosshair touch-none"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setPointer(null)}
      onContextMenu={event => event.preventDefault()}/></SheetViewport>
  </fieldset>;
}
