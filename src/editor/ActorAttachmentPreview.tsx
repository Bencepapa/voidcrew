import { useEffect, useMemo, useRef, useState } from "react";
import type { ActorAttachment, ActorAttachmentOffsets, ActorSocket } from "../game/actorAttachments";
import { defaultActorView, type ActorSheetLayout } from "../game/actorSheets";
import { t } from "../i18n";
import { attachmentArtGrip } from "../render/attachmentArtGrip";
import { actorAttachmentPlacement } from "../render/viewport/actorAttachmentPlacement";
import { attachmentPreviewArt } from "./PropAttachmentFields";
import { attachmentField, attachmentLabel as label } from "./attachmentEditorLabels";
import type { AnchorCell } from "./actorAnchorEdits";
import { drawFrame } from "./drawActorFrame";

const modes = ["walk", "turn", "fight", "die"] as const;
const width = 300, height = 250;

export function ActorAttachmentPreview({ image, layout, alignment, attachments, sockets, cell, worldHeight, actorScale }: {
  image: HTMLImageElement;
  layout: ActorSheetLayout & { cellAspect: number };
  alignment: ActorAttachmentOffsets;
  attachments: readonly ActorAttachment[];
  sockets: readonly ActorSocket[];
  cell: AnchorCell;
  worldHeight: number;
  actorScale: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<typeof modes[number]>("turn");
  const arts = useMemo(() => new Map(attachments.flatMap(att => {
    const art = attachmentPreviewArt(att);
    return art ? [[att.id, art] as const] : [];
  })), [attachments]);
  const pictures = useRef(new Map<string, HTMLImageElement>());
  useEffect(() => {
    const loaded = new Map<string, HTMLImageElement>();
    for (const { paths: { diffuse: url } } of arts.values()) {
      if (loaded.has(url)) continue;
      const existing = pictures.current.get(url);
      const picture = existing ?? new Image();
      if (!existing) picture.src = url;
      loaded.set(url, picture);
    }
    pictures.current = loaded;
  }, [arts]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const attacks = layout.shootRows ?? (layout.shootRow === undefined ? [] : [layout.shootRow]);
    const death = [...(layout.dieRows ?? []), layout.wreckRow, layout.wreckRow, layout.wreckRow]
      .filter((row): row is number => row !== undefined);
    const fight = [layout.idleRow, layout.idleRow, ...attacks, layout.idleRow, ...attacks, layout.hitRow]
      .filter((row): row is number => row !== undefined);
    const sequence = mode === "walk" ? layout.walkRows : mode === "fight" ? [...fight, ...death] : mode === "die" ? death : [cell.row];
    const h = Math.min(height * .67, width * .67 / layout.cellAspect);
    const w = h * layout.cellAspect;
    const parent = { w: worldHeight * layout.cellAspect, h: worldHeight };
    const px = h / parent.h;
    const start = performance.now();
    function paint() {
      if (!ctx) return;
      const step = Math.floor((performance.now() - start) / 180);
      const sector = step % 8;
      const view = mode === "turn" ? layout.directions?.[sector] ?? defaultActorView(layout.cols, sector) : { col: cell.col, mirror: false };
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
      const placed = (carrying ? attachments : []).flatMap(att => {
        const art = arts.get(att.id);
        const picture = art && pictures.current.get(art.paths.diffuse);
        if (!picture?.naturalWidth || !art) return [];
        const placement = actorAttachmentPlacement({
          att, socket: sockets.find(socket => socket.id === att.socket), layout, offsets: alignment, frame, parent,
          art: { w: art.height * picture.naturalWidth / picture.naturalHeight, h: art.height }, actorScale,
          itemGrip: attachmentArtGrip(att),
        });
        return placement.visible ? [{ placement, picture }] : [];
      });
      function drawArt(behind: boolean) {
        if (!ctx) return;
        for (const { placement: p, picture } of placed) {
          if ((p.z < 0) !== behind) continue;
          ctx.save();
          ctx.translate(x + p.x * px, y - p.y * px);
          ctx.rotate(-p.rotation);
          ctx.scale(p.scaleX * px, p.scaleY * px);
          ctx.drawImage(picture, -.5, -.5, 1, 1);
          ctx.restore();
        }
      }
      drawArt(true);
      drawFrame(ctx, image, layout, view.col, row, x - w / 2, y - h / 2, w, h, undefined, view.mirror);
      drawArt(false);
      ctx.fillStyle = "#d4d4d4";
      ctx.font = "12px sans-serif";
      ctx.fillText(t("editorShell.actorEditor.frameLabel", {
        col: view.col + 1, row: row + 1, mirrored: view.mirror ? t("editorShell.actorEditor.mirrored") : "",
      }), 8, 17);
    }
    paint();
    const timer = window.setInterval(paint, 60);
    return () => window.clearInterval(timer);
  }, [image, layout, alignment, attachments, sockets, cell, mode, worldHeight, actorScale, arts]);

  return <div className="flex min-w-0 flex-col gap-2">
    <label>{label("preview")} <select className={attachmentField} value={mode} onChange={event => setMode(event.target.value as typeof mode)}>
      {modes.map(value => <option key={value} value={value}>{label(value)}</option>)}
    </select></label>
    <canvas ref={canvas} width={width} height={height} className="h-auto max-w-full self-start rounded" aria-label={label("preview")}/>
  </div>;
}
