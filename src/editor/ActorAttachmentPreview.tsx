import { useEffect, useMemo, useRef, useState } from "react";
import type { ActorAttachment, ActorAttachmentOffsets, ActorSocket } from "../game/actorAttachments";
import { sequenceOf } from "../game/actorSequences";
import { turnViews, type ActorSheetLayout } from "../game/actorSheets";
import { t } from "../i18n";
import { attachmentField, attachmentLabel as label } from "./attachmentEditorLabels";
import type { AnchorCell } from "./actorAnchorEdits";
import { loadPictures, paintFitted } from "./actorFitting";
import type { ActorMask } from "./useActorMask";

const modes = ["walk", "turn", "fight", "die"] as const;
const width = 300, height = 250;

export function ActorAttachmentPreview({ image, layout, alignment, attachments, sockets, cell, worldHeight, actorScale, mask }: {
  image: HTMLImageElement;
  layout: ActorSheetLayout & { cellAspect: number };
  alignment: ActorAttachmentOffsets;
  attachments: readonly ActorAttachment[];
  sockets: readonly ActorSocket[];
  cell: AnchorCell;
  worldHeight: number;
  actorScale: number;
  mask?: ActorMask | null;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<typeof modes[number]>("turn");
  const pictures = useRef(new Map<string, HTMLImageElement>());
  const arts = useMemo(() => loadPictures(attachments, pictures.current), [attachments]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const attacks = layout.shootRows ?? (layout.shootRow === undefined ? [] : [layout.shootRow]);
    const death = [...(layout.dieRows ?? []), layout.wreckRow, layout.wreckRow, layout.wreckRow]
      .filter((row): row is number => row !== undefined);
    const fight = [layout.idleRow, layout.idleRow, ...attacks, layout.idleRow, ...attacks, ...sequenceOf(layout, "hit")]
      .filter((row): row is number => row !== undefined);
    const sequence = mode === "walk" ? layout.walkRows : mode === "fight" ? [...fight, ...death] : mode === "die" ? death : [cell.row];
    const h = Math.min(height * .67, width * .67 / layout.cellAspect);
    const w = h * layout.cellAspect;
    const parent = { w: worldHeight * layout.cellAspect, h: worldHeight };
    const start = performance.now();
    function paint() {
      if (!ctx) return;
      const step = Math.floor((performance.now() - start) / 180);
      const sector = step % 8;
      const views = turnViews(layout);
      const view = mode === "turn" ? views[sector % views.length] : { col: cell.col, mirror: false };
      const index = step % sequence.length;
      const row = sequence[index] ?? layout.idleRow;
      const carrying = mode !== "die" && (mode !== "fight" || index < fight.length);
      const frame = { ...view, row, onCeiling: false };
      const [dx, dy] = alignment.offsets[row * layout.cols + view.col] ?? [0, 0];
      const x = width / 2 + dx * (view.mirror ? -1 : 1) * h / alignment.cell[1];
      const y = height / 2 + dy * h / alignment.cell[1];
      ctx.fillStyle = "#262626";
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = false;
      paintFitted(ctx, {
        image, layout, alignment, sockets, attachments: carrying ? attachments : [], arts, mask, frame, parent, actorScale,
        centre: [x, y], w, h,
      });
      ctx.fillStyle = "#d4d4d4";
      ctx.font = "12px sans-serif";
      ctx.fillText(t("editorShell.actorEditor.frameLabel", {
        col: view.col + 1, row: row + 1, mirrored: view.mirror ? t("editorShell.actorEditor.mirrored") : "",
      }), 8, 17);
    }
    paint();
    const timer = window.setInterval(paint, 60);
    return () => window.clearInterval(timer);
  }, [image, layout, alignment, attachments, sockets, cell, mode, worldHeight, actorScale, arts, mask]);

  return <div className="flex min-w-0 flex-col gap-2">
    <label>{label("preview")} <select className={attachmentField} value={mode} onChange={event => setMode(event.target.value as typeof mode)}>
      {modes.map(value => <option key={value} value={value}>{label(value)}</option>)}
    </select></label>
    <canvas ref={canvas} width={width} height={height} className="h-auto max-w-full self-start rounded" aria-label={label("preview")}/>
  </div>;
}
