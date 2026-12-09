import {
  readActorAttachments, readActorEffects, readActorSockets,
  type ActorAttachment, type ActorEffect, type ActorSocket,
} from "./actorAttachments";
import type { ActorSheetLayout } from "./actorSheets";
export { attachmentAssetRefs as actorAttachmentAssetRefs } from "./propAttachments";

export interface ActorAttachmentFields {
  sockets?: ActorSocket[];
  attachments?: ActorAttachment[];
  effects?: ActorEffect[];
}

export function readActorAttachmentFields(
  raw: { sockets?: unknown; attachments?: unknown; effects?: unknown },
  grid: Pick<ActorSheetLayout, "cols" | "rows">,
): ActorAttachmentFields {
  const sockets = readActorSockets(raw.sockets, grid);
  const attachments = readActorAttachments(raw.attachments);
  const effects = readActorEffects(raw.effects);
  return {
    ...(sockets && { sockets }),
    ...(attachments && { attachments }),
    ...(effects && { effects }),
  };
}
