import {
  mirroredColumnAnchor, resolveSocket, type ActorAnchor, type ActorAttachmentOffsets, type ActorSocket,
} from "../game/actorAttachments";
import type { ActorSheetLayout } from "../game/actorSheets";
import { clamp } from "../game/propAttachments";

type Layout = ActorSheetLayout & { cellAspect: number };
export interface AnchorCell { row: number; col: number }
export const anchorKey = ({ row, col }: AnchorCell) => `${row}:${col}`;

export function authoredAnchor(socket: ActorSocket, layout: Layout, cell: AnchorCell) {
  return socket.frames?.[anchorKey(cell)] ?? (cell.row === layout.idleRow ? socket.cols[cell.col] : undefined);
}

export function frameAnchor(socket: ActorSocket, layout: Layout, offsets: ActorAttachmentOffsets, cell: AnchorCell) {
  const authored = authoredAnchor(socket, layout, cell);
  if (authored) return authored;
  const { x, y, angle, z, visible } = resolveSocket(socket, layout, offsets, cell.col, cell.row);
  if (visible) return { u: x + .5, v: y + .5, angle, layer: z < 0 ? "behind" : "front" } satisfies ActorAnchor;
}

export function writeFrameAnchor(socket: ActorSocket, layout: Layout, cell: AnchorCell, anchor?: ActorAnchor): ActorSocket {
  const key = anchorKey(cell);
  const point = anchor && { ...anchor, u: clamp(anchor.u, 0, 1), v: clamp(anchor.v, 0, 1) };
  if (cell.row === layout.idleRow && !socket.frames?.[key]) {
    const cols = Array.from({ length: layout.cols }, (_, col) => col === cell.col ? point ?? null : socket.cols[col] ?? null);
    return { ...socket, cols };
  }
  const frames = { ...socket.frames };
  if (point) frames[key] = point;
  else delete frames[key];
  return { ...socket, frames };
}

export function fillSocketColumns(socket: ActorSocket, layout: Layout): ActorSocket {
  const fallback = socket.cols.find(point => point != null);
  if (!fallback) return socket;
  const cols = Array.from({ length: layout.cols }, (_, col) =>
    socket.cols[col] ?? mirroredColumnAnchor(socket, layout, col, false) ?? fallback);
  return { ...socket, cols };
}

export function copyAnchorAcrossRow(
  socket: ActorSocket, layout: Layout, alignment: ActorAttachmentOffsets, cell: AnchorCell, anchor: ActorAnchor,
) {
  const rowStart = cell.row * layout.cols;
  const [dx, dy] = alignment.offsets[rowStart + cell.col] ?? [0, 0];
  const height = alignment.cell[1];
  let next = socket;
  for (let col = 0; col < layout.cols; col++) {
    if (col === cell.col) continue;
    const [targetX, targetY] = alignment.offsets[rowStart + col] ?? [0, 0];
    next = writeFrameAnchor(next, layout, { row: cell.row, col }, {
      ...anchor,
      u: anchor.u + (dx - targetX) / (height * layout.cellAspect),
      v: anchor.v + (targetY - dy) / height,
    });
  }
  return writeFrameAnchor(next, layout, cell, anchor);
}
