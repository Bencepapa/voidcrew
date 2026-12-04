// The pure part of "edit a published picture": which published images can be revised into a draft, the uuid their
// folder in the shared store has, and the draft made from their files. (No store or browser access here, so it is tested.)

import type { PickupAppearance } from "../game/items";
import type { SharedImage } from "../render/sharedImages";
import type { ImageDraft } from "./sharedImages";

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// "<world>_<type>_<uuid>" -> uuid ("" when the id is not of that shape: a built-in picture)
export function publishedUuid(image: Pick<SharedImage, "id" | "world" | "type">): string {
  const prefix = `${image.world}_${image.type}_`;
  const uuid = image.id.startsWith(prefix) ? image.id.slice(prefix.length) : "";
  return uuidPattern.test(uuid) ? uuid : "";
}

export function imageChannelUrls(metadata: { hasNormal?: unknown; hasDepth?: unknown }, base: string) {
  return {
    ...(metadata.hasNormal === true ? { normalUrl: base + "normal.png" } : {}),
    ...(metadata.hasDepth === true ? { depthUrl: base + "depth.png" } : {}),
  };
}

export function readImageChannels(value: Partial<ImageDraft>): ImageDraft["channelMaps"] {
  const maps = value.channelMaps ?? value.pickupMaps;
  const depth = maps?.depth instanceof Blob ? maps.depth : undefined;
  const normal = maps?.normal instanceof Blob ? maps.normal : value.decalNormal instanceof Blob ? value.decalNormal : undefined;
  const surface = value.type === "decal" && value.channelMaps?.surface instanceof Blob ? value.channelMaps.surface : undefined;
  const emissive = value.type === "decal" && value.channelMaps?.emissive instanceof Blob ? value.channelMaps.emissive : undefined;
  return depth || normal || surface || emissive ? {
    depth, normal, aiDepth: !!depth && maps?.aiDepth === true,
    ...(surface && { surface }), ...(emissive && { emissive }),
  } : undefined;
}

export const canReviseImage = (image: Pick<SharedImage, "id" | "world" | "type">) =>
  publishedUuid(image) !== "";

// the draft of a published picture: its files are the uploads. The published diffuse already has its transparency applied,
// so the draft keeps the alpha channel as it is; a pickup's maps become uploaded maps (the published files, auto-made or not).
export function draftFromPublished(image: SharedImage, files: { png: Blob | null; normal?: Blob; depth?: Blob; surface?: Blob; emissive?: Blob }): ImageDraft {
  const pickup = image.pickup;
  const appearance: PickupAppearance | undefined = pickup
    ? { category: pickup.category, height: pickup.height, glow: pickup.glow, ...(pickup.value !== undefined ? { value: pickup.value } : {}) }
    : undefined;
  return {
    id: image.id,
    uuid: publishedUuid(image),
    world: image.world,
    type: image.type,
    name: image.name,
    png: files.png,
    surface: image.surface,
    transparency: { source: "alpha", colorKey: "#ff00ff" },
    purpose: image.purpose,
    pickup: image.type === "item" ? appearance : undefined,
    normalStrength: image.normalStrength,
    channelMaps: readImageChannels({ type: image.type, channelMaps: {
      normal: image.normalAuto ? undefined : files.normal,
      depth: image.depthAuto ? undefined : files.depth,
      aiDepth: image.aiDepth, surface: files.surface, emissive: files.emissive,
    } }),
  };
}

export function imageChannelFlags(channels: ImageDraft["channelMaps"]) {
  return { hasNormal: true, hasDepth: true, normalAuto: !channels?.normal, depthAuto: !channels?.depth, aiDepth: channels?.aiDepth === true };
}
