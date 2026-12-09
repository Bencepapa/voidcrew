import type { ActorAttachment } from "../game/actorAttachments";
import { sharedImage } from "./sharedImages";
import { textureTuning } from "./textureTuning";

export function attachmentArtGrip({ sprite, item, pickup }: Pick<ActorAttachment, "sprite" | "item" | "pickup">) {
  if (sprite) return textureTuning(sprite)?.grip;
  const id = item ?? pickup;
  if (!id) return;
  const image = sharedImage(id);
  return image?.pickup?.grip ?? image?.grip ?? textureTuning("item_" + id)?.grip;
}
