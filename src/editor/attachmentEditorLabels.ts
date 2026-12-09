import { t, type Key } from "../i18n";

export type AttachmentLabel = Extract<Key, `assetManager.npcAttachments.${string}`> extends `assetManager.npcAttachments.${infer Label}` ? Label : never;
export const attachmentLabel = (label: AttachmentLabel) => t(`assetManager.npcAttachments.${label}`);
export const attachmentField = "rounded border border-neutral-700 bg-neutral-900 px-2 py-1 disabled:opacity-50";
export const attachmentButton = "rounded border border-neutral-600 bg-neutral-800 px-2 py-1 hover:bg-neutral-700 disabled:opacity-50";
