// A figure with what it holds and wears, drawn as the game draws it: each
// attachment placed on its grip point, the cover mask's pixels over it.

import { MASK_CHANNEL } from "../game/actorMask";
import type { ActorAttachment, ActorAttachmentOffsets, ActorSocket } from "../game/actorAttachments";
import type { ActorSheetLayout } from "../game/actorSheets";
import { attachmentArtGrip } from "../render/attachmentArtGrip";
import { actorAttachmentPlacement, type ActorFrame } from "../render/viewport/actorAttachmentPlacement";
import { drawFrame } from "./drawActorFrame";
import { attachmentPreviewArt } from "./PropAttachmentFields";
import type { ActorMask } from "./useActorMask";

export type FittedPictures = Map<string, { height: number; picture: HTMLImageElement }>;

// the pictures of these attachments by attachment id, kept in `cache` by file
export function loadPictures(attachments: readonly ActorAttachment[], cache: Map<string, HTMLImageElement>): FittedPictures {
  return new Map(attachments.flatMap(att => {
    const art = attachmentPreviewArt(att);
    if (!art) return [];
    const url = art.paths.diffuse;
    let picture = cache.get(url);
    if (!picture) {
      picture = new Image();
      picture.src = url;
      cache.set(url, picture);
    }
    return [[att.id, { height: art.height, picture }] as const];
  }));
}

export function paintFitted(ctx: CanvasRenderingContext2D, o: {
  image: HTMLImageElement;
  layout: ActorSheetLayout & { cellAspect: number };
  alignment: ActorAttachmentOffsets;
  sockets: readonly ActorSocket[];
  attachments: readonly ActorAttachment[];
  arts: FittedPictures;
  mask?: ActorMask | null;
  frame: ActorFrame;
  parent: { w: number; h: number };
  actorScale: number;
  // where the figure's quad goes on the canvas
  centre: [number, number];
  w: number;
  h: number;
}) {
  const { image, layout, frame, parent, w, h, centre: [x, y] } = o;
  const px = h / parent.h;
  const placed = o.attachments.flatMap(att => {
    const art = o.arts.get(att.id);
    if (!art?.picture.naturalWidth) return [];
    const placement = actorAttachmentPlacement({
      att, socket: o.sockets.find(socket => socket.id === att.socket), layout, offsets: o.alignment, frame, parent,
      art: { w: art.height * art.picture.naturalWidth / art.picture.naturalHeight, h: art.height }, actorScale: o.actorScale,
      itemGrip: attachmentArtGrip(att),
    });
    return placement.visible ? [{ placement, picture: art.picture, socket: att.socket }] : [];
  });
  const cellW = image.width / layout.cols, cellH = image.height / layout.rows;
  function drawArt(behind: boolean) {
    for (const { placement: p, picture, socket } of placed) {
      if ((p.z < 0) !== behind) continue;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(x + p.x * px, y - p.y * px);
      ctx.rotate(-p.rotation);
      ctx.scale(p.scaleX * px, p.scaleY * px);
      ctx.drawImage(picture, -.5, -.5, 1, 1);
      ctx.restore();
      if (behind || !o.mask || !Object.hasOwn(MASK_CHANNEL, socket)) continue;
      const cover = o.mask.cover({ x: Math.round(frame.col * cellW), y: Math.round(frame.row * cellH), w: Math.round(cellW), h: Math.round(cellH) }, MASK_CHANNEL[socket]);
      drawFrame(ctx, cover, { cols: 1, rows: 1 }, 0, 0, x - w / 2, y - h / 2, w, h, undefined, frame.mirror);
    }
  }
  drawArt(true);
  drawFrame(ctx, image, layout, frame.col, frame.row, x - w / 2, y - h / 2, w, h, undefined, frame.mirror);
  drawArt(false);
}
