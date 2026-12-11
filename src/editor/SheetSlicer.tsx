import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { toned } from "./groupTones";
import { SheetViewport } from "./SheetViewport";
import { evenSlicing, frameRect, moveCut, repackSheet, slicedCell, slicingFits, type SheetSlicing } from "./sheetSlicing";
import { errorText } from "./TexturePanel";

const button = "rounded-sm border border-neutral-700 bg-neutral-800 px-2 py-1 hover:bg-neutral-700 disabled:opacity-50";
const GRAB = 6; // screen pixels around a cut line that take hold of it

type Drag = { axis: "xs" | "ys"; index: number } | { frame: number; x: number; y: number; from: [number, number] };

export interface SheetSlicerProps {
  // the sheet to cut (transparency applied), and where the cutting starts
  load: () => Promise<{ image: Blob; initial?: SheetSlicing }>;
  // changes when `load` would give something else
  version: unknown;
  cols: number;
  rows: number;
  disabled?: boolean;
  onApply: (slicing: SheetSlicing) => Promise<void>;
}

export function SheetSlicer(props: SheetSlicerProps) {
  const [open, setOpen] = useState(true);
  return <details {...toned("teal")} className="tone-boxed p-2" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary {...toned("teal")} className="tone-boxed cursor-pointer font-semibold">{t("assetManager.slicer.title")}</summary>
    {open && <Slicer {...props}/>}
  </details>;
}

function Slicer({ load, version, cols, rows, disabled, onApply }: SheetSlicerProps) {
  const [source, setSource] = useState<{ canvas: HTMLCanvasElement; pixels: ImageData } | null>(null);
  const [slicing, setSlicing] = useState<SheetSlicing | null>(null);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sheet = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    let live = true;
    setSource(null);
    setError("");
    void (async () => {
      const { image, initial } = await load();
      const bitmap = await createImageBitmap(image, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      if (!live) return;
      setSource({ canvas, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height) });
      setSlicing(initial && slicingFits(initial, cols, rows) ? initial : evenSlicing(canvas.width, canvas.height, cols, rows));
      setSelected(0);
    })().catch(reason => { if (live) setError(errorText(reason)); });
    return () => { live = false; };
  }, [version, cols, rows]);

  const ready = source && slicing && slicingFits(slicing, cols, rows);
  // the margin left of and above the picture, where the lines' grips are
  const margin = source ? Math.max(14, Math.round(Math.max(source.canvas.width, source.canvas.height) / 28)) : 0;
  const col = selected % cols, row = Math.floor(selected / cols);

  useEffect(() => {
    const ctx = sheet.current?.getContext("2d");
    if (!ctx || !ready) return;
    const { width, height } = source.canvas;
    const line = Math.max(1, Math.max(width, height) / 600);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, width + margin * 1.5, height + margin * 1.5);
    ctx.setTransform(1, 0, 0, 1, margin, margin);
    ctx.fillStyle = "#222";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source.canvas, 0, 0);
    ctx.lineWidth = line;
    ctx.strokeStyle = "rgba(80, 220, 120, 0.9)";
    ctx.beginPath();
    for (const x of slicing.xs) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
    for (const y of slicing.ys) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
    ctx.stroke();
    // a grip outside the picture for every line: pointed at it
    ctx.fillStyle = "#50dc78";
    const tip = margin * .8, half = margin * .32;
    const grip = (points: [number, number][]) => {
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.fill();
    };
    for (const x of slicing.xs) grip([[x, 0], [x - half, -tip * .5], [x - half, -tip], [x + half, -tip], [x + half, -tip * .5]]);
    for (const y of slicing.ys) grip([[0, y], [-tip * .5, y - half], [-tip, y - half], [-tip, y + half], [-tip * .5, y + half]]);
    for (let i = 0; i < cols * rows; i++) {
      const [dx, dy] = slicing.shifts[i];
      if (i !== selected && !dx && !dy) continue;
      const rect = frameRect(slicing, i % cols, Math.floor(i / cols));
      ctx.strokeStyle = i === selected ? "#ffd24a" : "#58a";
      ctx.lineWidth = line * (i === selected ? 2 : 1);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
  });

  // the selected frame as it will stand in its new cell
  useEffect(() => {
    const canvas = preview.current;
    if (!canvas || !ready) return;
    const rect = frameRect(slicing, col, row);
    const [cw, ch] = slicedCell(slicing);
    const one = repackSheet(source.pixels, { xs: [0, rect.w], ys: [0, rect.h], shifts: [[rect.x, rect.y]] });
    canvas.width = cw;
    canvas.height = ch;
    canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(one.data), one.width, one.height),
      Math.floor((cw - rect.w) / 2), ch - rect.h);
  });

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const scale = event.currentTarget.width / bounds.width;
    return { x: (event.clientX - bounds.left) * scale - margin, y: (event.clientY - bounds.top) * scale - margin, grab: GRAB * scale };
  };
  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ready || disabled || busy || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    const { x, y, grab } = point(event);
    const nearest = (axis: "xs" | "ys", at: number) => slicing[axis]
      .map((cut, index) => ({ axis, index, far: Math.abs(cut - at) }))
      .reduce((best, next) => next.far < best.far ? next : best);
    const hit = [nearest("xs", x), nearest("ys", y)].sort((a, b) => a.far - b.far)[0];
    // (a grip in the margin: its line, however thin the picture is shown)
    if (x < 0 || y < 0) {
      const line = y < 0 ? nearest("xs", x) : nearest("ys", y);
      if (line.far <= Math.max(grab, margin / 2)) drag.current = { axis: line.axis, index: line.index };
      return;
    }
    if (hit.far <= grab) { drag.current = { axis: hit.axis, index: hit.index }; return; }
    // inside the selected frame's rect: move it; else select the frame under the pointer
    const rect = frameRect(slicing, col, row);
    let frame = selected;
    if (x < rect.x || x > rect.x + rect.w || y < rect.y || y > rect.y + rect.h) {
      const at = (cuts: number[], v: number) => Math.max(0, Math.min(cuts.length - 2, cuts.findIndex(cut => cut > v) - 1));
      frame = at(slicing.ys, y) * cols + at(slicing.xs, x);
      setSelected(frame);
    }
    drag.current = { frame, x, y, from: slicing.shifts[frame] };
  };
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const held = drag.current;
    if (!held || !ready) return;
    const { x, y } = point(event);
    if ("axis" in held) {
      const size = held.axis === "xs" ? source.canvas.width : source.canvas.height;
      setSlicing({ ...slicing, [held.axis]: moveCut(slicing[held.axis], held.index, held.axis === "xs" ? x : y, size) });
    } else {
      // (the rect follows the pointer)
      setShift(held.frame, [Math.round(held.from[0] + x - held.x), Math.round(held.from[1] + y - held.y)]);
    }
  };
  const setShift = (frame: number, shift: [number, number]) =>
    setSlicing(current => current && { ...current, shifts: current.shifts.map((s, i) => i === frame ? shift : s) });
  const key = (event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const by = moves[event.key];
    if (!by || !ready || disabled || busy) return;
    event.preventDefault();
    event.stopPropagation();
    setShift(selected, [slicing.shifts[selected][0] + by[0], slicing.shifts[selected][1] + by[1]]);
  };

  async function apply() {
    if (!ready) return;
    setBusy(true);
    setError("");
    try { await onApply(slicing); }
    catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  }

  if (!ready) return error ? <p role="alert" className="mt-2 text-red-300">{error}</p> : <p className="mt-2 text-neutral-400">…</p>;
  const rect = frameRect(slicing, col, row);
  const [cw, ch] = slicedCell(slicing);
  return <div className="mt-2 space-y-2">
    <p className="text-neutral-400">{t("assetManager.slicer.hint")}</p>
    <div className="grid items-start gap-3 md:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
      {/* (arrow keys move the frame here, not the alignment's below) */}
      <div data-actor-anchor-editor="" onKeyDown={key}>
        <SheetViewport height="max(22rem, 70vh)"><canvas ref={sheet} width={source.canvas.width + margin * 1.5} height={source.canvas.height + margin * 1.5}
          className="cursor-crosshair touch-none" tabIndex={0} aria-label={t("assetManager.slicer.title")}
          onPointerDown={down} onPointerMove={move}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}/></SheetViewport>
      </div>
      <div className="space-y-2">
        <p>{t("assetManager.slicer.frame", { col: col + 1, row: row + 1, w: rect.w, h: rect.h })}</p>
        <SheetViewport height="max(14rem, 40vh)"><canvas ref={preview}/></SheetViewport>
        <p>{t("assetManager.slicer.cell", { w: cw, h: ch })}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={busy || disabled} onClick={() => setShift(selected, [0, 0])}>{t("assetManager.slicer.resetFrame")}</button>
          <button type="button" className={button} disabled={busy || disabled}
            onClick={() => setSlicing(evenSlicing(source.canvas.width, source.canvas.height, cols, rows))}>{t("assetManager.slicer.even")}</button>
          <button type="button" className={button} disabled={busy || disabled} onClick={() => void apply()}>{t("assetManager.slicer.apply")}</button>
        </div>
        {error && <p role="alert" className="text-red-300">{error}</p>}
      </div>
    </div>
  </div>;
}
