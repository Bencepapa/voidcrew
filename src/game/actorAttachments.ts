import { ACTOR_VIEW_SECTORS, defaultActorView, MAX_ACTOR_COLUMNS, type ActorSheetLayout } from "./actorSheets";
import {
  clamp, finite, isAttachmentId, object, readAttachmentChance, readAttachmentFields, readAttachmentRows,
  readAttachmentUV, reference, type AttachmentChance, type PropAttachment,
} from "./propAttachments";

export type AnchorLayer = "front" | "behind" | "hidden";

// UVs are measured from the bottom left. Angles are counterclockwise in degrees.
export interface AttachmentGrip {
  u: number;
  v: number;
  angle?: number;
}

export interface ActorAnchor extends AttachmentGrip {
  layer?: AnchorLayer;
}

export interface ActorSocket {
  id: string;
  // Anchors on the idle row, one per sheet column.
  cols: (ActorAnchor | null)[];
  // Raw cell UVs, indexed by "row:col".
  frames?: Record<string, ActorAnchor>;
}

export interface ActorAttachment extends Omit<PropAttachment, "anchor" | "offsetZ" | "respawn" | "pickup"> {
  socket: string;
  pickup?: string | null;
  grip?: AttachmentGrip;
  /** Defaults to "drop". */
  onDeath?: "drop" | "vanish";
  /** Defaults to true. */
  scaleWithActor?: boolean;
}

export interface ActorEffect {
  id: string;
  socket: string;
  kind: "light" | "flame" | "smoke";
  color?: string;
  intensity?: number;
  range?: number;
  flicker?: number;
  offset?: { u: number; v: number };
  chance?: AttachmentChance;
  layer?: "front" | "behind";
}

const STANDARD_SOCKETS = new Set(["handR", "handL", "head"]);
const MAX_ACTOR_ATTACHMENTS = 6;
const MAX_ACTOR_EFFECTS = 4;

export function readAttachmentGrip(raw: unknown): AttachmentGrip | undefined {
  if (!object(raw)) return;
  const uv = readAttachmentUV(raw);
  if (!uv) return;
  if (raw.angle === undefined) return uv;
  if (!finite(raw.angle)) return;
  return { ...uv, angle: clamp(raw.angle, -360, 360) };
}

function readActorAnchor(raw: unknown): ActorAnchor | undefined {
  if (!object(raw)) return;
  const grip = readAttachmentGrip(raw);
  if (!grip) return;
  const { layer } = raw;
  if (layer === undefined) return grip;
  if (layer === "front" || layer === "behind" || layer === "hidden") return { ...grip, layer };
}

type ActorGrid = Pick<ActorSheetLayout, "cols" | "rows">;

function readActorSocket(raw: unknown, grid: ActorGrid): ActorSocket | undefined {
  if (!object(raw)) return;
  const { id, cols, frames: rawFrames } = raw;
  if (!reference(id) || !Array.isArray(cols)) return;
  const columnCount = Math.min(grid.cols, cols.length, MAX_ACTOR_COLUMNS);
  const socket: ActorSocket = {
    id, cols: Array.from({ length: columnCount }, (_, col) => readActorAnchor(cols[col]) ?? null),
  };
  if (rawFrames === undefined) return socket;
  if (!object(rawFrames)) return;
  const frames: Record<string, ActorAnchor> = {};
  for (const [key, value] of Object.entries(rawFrames)) {
    const cell = /^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(key);
    if (!cell || Number(cell[1]) >= grid.rows || Number(cell[2]) >= grid.cols) continue;
    const anchor = readActorAnchor(value);
    if (anchor) frames[key] = anchor;
  }
  socket.frames = frames;
  return socket;
}

export function readActorSockets(raw: unknown, grid: ActorGrid): ActorSocket[] | undefined {
  if (!Array.isArray(raw) || !Number.isSafeInteger(grid.cols) || grid.cols < 1 ||
      !Number.isSafeInteger(grid.rows) || grid.rows < 1) return;
  const sockets = new Map<string, ActorSocket>();
  let hasCustomSocket = false;
  for (const row of raw) {
    const socket = readActorSocket(row, grid);
    if (!socket || sockets.has(socket.id)) continue;
    if (!STANDARD_SOCKETS.has(socket.id)) {
      if (hasCustomSocket) continue;
      hasCustomSocket = true;
    }
    sockets.set(socket.id, socket);
    if (sockets.size === STANDARD_SOCKETS.size + 1) break;
  }
  return [...sockets.values()];
}

function readActorAttachment(raw: unknown): ActorAttachment | undefined {
  if (!object(raw) || !reference(raw.socket)) return;
  const fields = readAttachmentFields(raw);
  if (!fields || (!fields.item && !fields.sprite)) return;
  const { onDeath = "drop", scaleWithActor } = raw;
  if (onDeath !== "drop" && onDeath !== "vanish") return;
  if (scaleWithActor !== undefined && typeof scaleWithActor !== "boolean") return;
  const att: ActorAttachment = { ...fields, socket: raw.socket, onDeath };
  if (scaleWithActor !== undefined) att.scaleWithActor = scaleWithActor;
  if (raw.grip !== undefined) {
    const grip = readAttachmentGrip(raw.grip);
    if (!grip) return;
    att.grip = grip;
  }
  return att;
}

export function readActorAttachments(raw: unknown): ActorAttachment[] | undefined {
  return readAttachmentRows(raw, readActorAttachment, MAX_ACTOR_ATTACHMENTS);
}

function readActorEffect(raw: unknown): ActorEffect | undefined {
  if (!object(raw)) return;
  const { id, socket, kind, color, intensity, range, flicker, offset, chance, layer } = raw;
  if (!isAttachmentId(id) || !reference(socket)) return;
  if (kind !== "light" && kind !== "flame" && kind !== "smoke") return;
  if (color !== undefined && (typeof color !== "string" || !/^#?[0-9a-f]{6}$/i.test(color))) return;
  if (intensity !== undefined && !finite(intensity)) return;
  if (range !== undefined && !finite(range)) return;
  if (flicker !== undefined && !finite(flicker)) return;
  if (layer !== undefined && layer !== "front" && layer !== "behind") return;

  const effect: ActorEffect = { id, socket, kind };
  if (color !== undefined) effect.color = color.startsWith("#") ? color : `#${color}`;
  if (intensity !== undefined) effect.intensity = clamp(intensity, 0, 3);
  if (range !== undefined) effect.range = clamp(range, 0, 16);
  if (flicker !== undefined) effect.flicker = clamp(flicker, 0, 1);
  if (layer !== undefined) effect.layer = layer;
  if (offset !== undefined) {
    if (!object(offset) || !finite(offset.u) || !finite(offset.v)) return;
    effect.offset = { u: clamp(offset.u, -1, 1), v: clamp(offset.v, -1, 1) };
  }
  if (chance !== undefined) {
    effect.chance = readAttachmentChance(chance);
    if (!effect.chance) return;
  }
  return effect;
}

export function readActorEffects(raw: unknown): ActorEffect[] | undefined {
  return readAttachmentRows(raw, readActorEffect, MAX_ACTOR_EFFECTS);
}

type SocketLayout = Pick<ActorSheetLayout, "cols" | "idleRow" | "dieRows" | "wreckRow" | "directions"> & {
  cellAspect?: number;
};

export interface ActorAttachmentOffsets {
  cell: readonly [width: number, height: number];
  // Sheet-pixel shifts right and down, row by row, as in actorOffsets.ts.
  offsets: readonly (readonly [dx: number, dy: number])[];
}

export interface ResolvedSocket {
  // Centered fractions of the actor quad's width and height. z is in world units.
  x: number;
  y: number;
  z: number;
  angle: number;
  visible: boolean;
  flip: boolean;
  flipY: boolean;
}

function mirroredColumnAnchor(socket: ActorSocket, layout: SocketLayout, col: number, mirror: boolean) {
  const views = ACTOR_VIEW_SECTORS.map((_, sector) => layout.directions?.[sector] ?? defaultActorView(layout.cols, sector));
  // Prefer sectors where the current column is used with the same orientation.
  for (const orientation of [mirror, !mirror]) {
    for (const [sector, view] of views.entries()) {
      if (view.col !== col || view.mirror !== orientation) continue;
      const opposite = views[(views.length - sector) % views.length];
      const anchor = socket.cols[opposite.col];
      if (anchor) return { ...anchor, u: 1 - anchor.u, angle: -(anchor.angle ?? 0) };
    }
  }
}

const HIDDEN_SOCKET: ResolvedSocket = { x: 0, y: 0, z: 0, angle: 0, visible: false, flip: false, flipY: false };

export function resolveSocket(
  socket: ActorSocket, layout: SocketLayout, offsets: ActorAttachmentOffsets | undefined,
  col: number, row: number, mirror = false, onCeiling = false,
): ResolvedSocket {
  const override = socket.frames?.[`${row}:${col}`];
  if (!override && (row === layout.wreckRow || layout.dieRows?.includes(row))) return { ...HIDDEN_SOCKET };
  const anchor = override ?? socket.cols[col] ?? mirroredColumnAnchor(socket, layout, col, mirror) ??
    socket.cols.find(point => point != null);
  if (!anchor || anchor.layer === "hidden") return { ...HIDDEN_SOCKET };

  const flipY = onCeiling && !override;
  let x = anchor.u - 0.5;
  let y = (anchor.v - 0.5) * (flipY ? -1 : 1);
  if (!override && offsets) {
    const [idleX, idleY] = offsets.offsets[layout.idleRow * layout.cols + col] ?? [0, 0];
    const [frameX, frameY] = offsets.offsets[row * layout.cols + col] ?? [0, 0];
    // The renderer scales both pixel shifts by height / cell pixel height.
    // A built-in sheet can have a display aspect different from the image's aspect.
    const widthInPixels = layout.cellAspect === undefined ? offsets.cell[0] : offsets.cell[1] * layout.cellAspect;
    x += (idleX - frameX) / widthInPixels;
    // The parent mesh shifts down even when its UVs are flipped vertically.
    y += (frameY - idleY) / offsets.cell[1];
  }
  return {
    x: mirror ? -x : x, y, z: anchor.layer === "behind" ? -0.01 : 0.01,
    angle: (anchor.angle ?? 0) * (mirror === flipY ? 1 : -1),
    visible: true, flip: mirror, flipY,
  };
}

interface QuadSize { w: number; h: number }

// Parent and art dimensions are the final, scaled sizes in world units.
export function placeOnSocket(
  socket: ResolvedSocket, grip: AttachmentGrip | undefined, parent: QuadSize, art: QuadSize, flipX = false,
) {
  const flip = socket.flip !== flipX;
  const gripX = ((grip?.u ?? 0.5) - 0.5) * art.w * (flip ? -1 : 1);
  const gripY = ((grip?.v ?? 0.5) - 0.5) * art.h * (socket.flipY ? -1 : 1);
  const gripAngle = (grip?.angle ?? 0) * (flip === socket.flipY ? 1 : -1);
  const angle = socket.angle - gripAngle;
  const radians = angle * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  return {
    ...socket, flip, angle,
    x: socket.x * parent.w - (gripX * cos - gripY * sin),
    y: socket.y * parent.h - (gripX * sin + gripY * cos),
  };
}
