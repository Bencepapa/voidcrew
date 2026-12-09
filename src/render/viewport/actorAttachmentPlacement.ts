import {
  placeOnSocket, resolveSocket, type ActorAttachment, type ActorAttachmentOffsets, type ActorSocket, type AttachmentGrip,
} from "../../game/actorAttachments";

type PlacementLayout = Parameters<typeof resolveSocket>[1];

export interface ActorFrame {
  col: number;
  row: number;
  mirror: boolean;
  onCeiling: boolean;
}

export interface AttachmentPlacement {
  visible: boolean;
  // In the actor quad's local space (world units); +z faces the camera.
  x: number;
  y: number;
  z: number;
  // Radians, counterclockwise in the quad's plane.
  rotation: number;
  // A unit quad's scale: the art's size, negative where it is mirrored.
  scaleX: number;
  scaleY: number;
}

const HIDDEN: AttachmentPlacement = { visible: false, x: 0, y: 0, z: 0, rotation: 0, scaleX: 1, scaleY: 1 };

// Where an attachment's unit quad sits on its actor's quad for one sheet
// frame: its grip on the socket's point, turned by the socket's angle less
// the grip's, mirrored with the frame (and its own flipX), upside down on
// the ceiling. Scaled with the actor's size unless scaleWithActor is false.
export function actorAttachmentPlacement(opts: {
  att: Pick<ActorAttachment, "grip" | "flipX" | "scale" | "scaleWithActor">;
  socket: ActorSocket | undefined;
  layout: PlacementLayout;
  offsets: ActorAttachmentOffsets | undefined;
  frame: ActorFrame;
  // The actor quad's size in world units.
  parent: { w: number; h: number };
  // The art's unscaled size in world units.
  art: { w: number; h: number };
  // The actor type's size factor (Asset Manager).
  actorScale: number;
  // The item's own grip, when the attachment has none.
  itemGrip?: AttachmentGrip;
}): AttachmentPlacement {
  const { att, socket, layout, offsets, frame, parent, art, actorScale, itemGrip } = opts;
  if (!socket) return HIDDEN;
  const resolved = resolveSocket(socket, layout, offsets, frame.col, frame.row, frame.mirror, frame.onCeiling);
  if (!resolved.visible) return HIDDEN;
  const scale = (att.scale ?? 1) * (att.scaleWithActor === false ? 1 : actorScale);
  const size = { w: art.w * scale, h: art.h * scale };
  const placed = placeOnSocket(resolved, att.grip ?? itemGrip, parent, size, att.flipX === true);
  return {
    visible: true,
    x: placed.x,
    y: placed.y,
    z: placed.z,
    rotation: placed.angle * Math.PI / 180,
    scaleX: size.w * (placed.flip ? -1 : 1),
    scaleY: size.h * (placed.flipY ? -1 : 1),
  };
}
