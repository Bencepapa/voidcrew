import { useEffect, useRef, type KeyboardEvent } from "react";
import type { ActorAnchor, ActorAttachmentOffsets, ActorSocket, AnchorLayer } from "../game/actorAttachments";
import type { ActorSheetLayout } from "../game/actorSheets";
import { clamp } from "../game/propAttachments";
import { t } from "../i18n";
import { AnchorPointCanvas, drawAnchor } from "./AnchorPointCanvas";
import { attachmentButton, attachmentField, attachmentLabel as label } from "./attachmentEditorLabels";
import { anchorKey, authoredAnchor, copyAnchorAcrossRow, fillSocketColumns, frameAnchor, writeFrameAnchor, type AnchorCell } from "./actorAnchorEdits";
import { drawFrame } from "./drawActorFrame";
import { NumberField } from "./NumberField";
import { SheetViewport } from "./SheetViewport";

export function ActorAnchorGrid({ image, layout, alignment, cell, onCell, socket, onChange }: {
  image: HTMLImageElement;
  layout: ActorSheetLayout & { cellAspect: number };
  alignment: ActorAttachmentOffsets;
  cell: AnchorCell;
  onCell: (cell: AnchorCell) => void;
  socket: ActorSocket;
  onChange?: (socket: ActorSocket) => void;
}) {
  const sheet = useRef<HTMLCanvasElement>(null);
  const rowControl = useRef<HTMLSelectElement>(null);
  const baseHeight = Math.min(88, 88 / layout.cellAspect);
  const w = Math.max(1, Math.round(baseHeight * layout.cellAspect));
  const h = Math.max(1, Math.round(baseHeight));
  const frameHeight = Math.min(230, 240 / layout.cellAspect);
  const frameH = Math.max(1, Math.round(frameHeight));
  const frameW = Math.max(1, Math.round(frameHeight * layout.cellAspect));
  const selected = frameAnchor(socket, layout, alignment, cell);
  const hasOverride = !!socket.frames?.[anchorKey(cell)];
  const authored = authoredAnchor(socket, layout, cell);
  const layer: AnchorLayer = selected?.layer ?? "front";
  const commit = (anchor?: ActorAnchor) => onChange?.(writeFrameAnchor(socket, layout, cell, anchor));

  useEffect(() => {
    const ctx = sheet.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#262626";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (let row = 0; row < layout.rows; row++) {
      for (let col = 0; col < layout.cols; col++) {
        const x = col * w, y = row * h;
        drawFrame(ctx, image, layout, col, row, x, y, w, h);
        const active = row === cell.row && col === cell.col;
        const point = frameAnchor(socket, layout, alignment, { col, row });
        const override = socket.frames?.[anchorKey({ col, row })];
        ctx.strokeStyle = active ? "#fcd34d" : override ? "#5eead4" : "#525252";
        ctx.lineWidth = active || override ? 2 : 1;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        if (!point) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.translate(x, y);
        const direct = override || (row === layout.idleRow && socket.cols[col]);
        drawAnchor(ctx, point, w, h, point.layer === "hidden" ? "#fb7185" : direct ? "#5eead4" : "#a3a3a3", direct ? 4 : 3);
        ctx.restore();
      }
    }
  }, [image, layout, alignment, cell, socket, w, h]);

  function nextFrame(event: KeyboardEvent<HTMLCanvasElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      rowControl.current?.focus();
      return;
    }
    if (event.key !== "Tab" || !onChange) return;
    const index = cell.row * layout.cols + cell.col + (event.shiftKey ? -1 : 1);
    if (index < 0 || index >= layout.rows * layout.cols) return;
    event.preventDefault();
    onCell({ row: Math.floor(index / layout.cols), col: index % layout.cols });
  }

  return <div data-actor-anchor-editor className="grid min-w-0 gap-4"
    style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 19rem), 1fr))" }}>
    <div className="min-w-0 space-y-2">
      <p className="text-neutral-400">{label(onChange ? "gridHint" : "readOnly")}</p>
      <SheetViewport key={`${layout.cols}x${layout.rows}`} height="max(16rem, 50vh)">
        <canvas ref={sheet} width={w * layout.cols} height={h * layout.rows} className="cursor-pointer"
          tabIndex={0} aria-label={label("sheet")} onKeyDown={nextFrame}
          onClick={event => {
            const canvas = event.currentTarget;
            canvas.focus({ preventScroll: true });
            const rect = canvas.getBoundingClientRect();
            const x = clamp((event.clientX - rect.left) / rect.width * layout.cols, 0, layout.cols - Number.EPSILON * layout.cols);
            const y = clamp((event.clientY - rect.top) / rect.height * layout.rows, 0, layout.rows - Number.EPSILON * layout.rows);
            const col = Math.floor(x), row = Math.floor(y);
            if (row === cell.row && col === cell.col && onChange) commit({ ...selected, u: x - col, v: 1 - (y - row) });
            else onCell({ col, row });
          }}/>
      </SheetViewport>
    </div>
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <label>{label("row")} <select ref={rowControl} className={attachmentField} value={cell.row} onChange={event => onCell({ ...cell, row: +event.target.value })}>
          {Array.from({ length: layout.rows }, (_, row) => <option key={row} value={row}>
            {row === layout.idleRow ? t("assetManager.npcAttachments.idleRow", { n: row + 1 })
              : (layout.shootRows ?? [layout.shootRow]).includes(row) ? t("assetManager.npcAttachments.attackRow", { n: row + 1 }) : row + 1}
          </option>)}
        </select></label>
        <label>{label("column")} <select className={attachmentField} value={cell.col} onChange={event => onCell({ ...cell, col: +event.target.value })}>
          {Array.from({ length: layout.cols }, (_, col) => <option key={col} value={col}>{col + 1}</option>)}
        </select></label>
      </div>
      <div role="status" className={authored ? "text-teal-300" : "text-neutral-400"}>
        {label(hasOverride ? "override" : authored ? "columnAnchor" : selected ? "inherited" : "unplaced")}
      </div>
      <AnchorPointCanvas width={frameW} height={frameH} point={selected}
        draw={ctx => drawFrame(ctx, image, layout, cell.col, cell.row, 0, 0, frameW, frameH)}
        label={label("frame")} disabled={!onChange} onKeyDown={nextFrame}
        onChange={point => commit({ ...point, layer })}/>
      <fieldset disabled={!onChange} className="flex min-w-0 flex-wrap items-center gap-2">
        <label>{label("layer")} <select className={attachmentField} value={layer} onChange={event =>
          commit({ ...(selected ?? { u: .5, v: .5 }), layer: event.target.value as AnchorLayer })}>
          {(["front", "behind", "hidden"] as const).map(value => <option key={value} value={value}>{label(value)}</option>)}
        </select></label>
        <NumberField className="w-28" disabled={!selected || !onChange} label={label("angle")} min={-360} max={360} step={1} value={selected?.angle ?? 0}
          onChange={angle => { if (selected) commit({ ...selected, angle }); }}/>
        <button type="button" className={attachmentButton} disabled={!authored} onClick={() => commit()}>{label("clearPoint")}</button>
        <button type="button" className={attachmentButton} disabled={!socket.cols.some(Boolean)}
          onClick={() => onChange?.(fillSocketColumns(socket, layout))}>{label("mirrorFill")}</button>
        <button type="button" className={attachmentButton} disabled={!selected}
          onClick={() => { if (selected) onChange?.(copyAnchorAcrossRow(socket, layout, alignment, cell, selected)); }}>{label("copyRow")}</button>
      </fieldset>
    </div>
  </div>;
}
