import type { AttachmentContext } from "./mapEnvironment";

export type AttachmentWhen = "night" | "day" | "dusk" | "rain" | "snow" | `flag:${string}`;

export interface AttachmentChance {
  base: number;
  mods?: { when: AttachmentWhen; mul: number }[];
}

export interface PropAttachment {
  id: string;
  sprite?: string;
  item?: string;
  anchor: { u: number; v: number };
  offsetZ?: number;
  scale?: number;
  flipX?: boolean;
  pickup: string | null;
  count?: number;
  chance?: AttachmentChance;
  respawn?: { min: number; max: number };
}

export function attachmentAssetRefs(attachments: readonly Partial<Pick<PropAttachment, "sprite" | "item" | "pickup">>[] | undefined) {
  const refs: { kind: "texture" | "item"; id: string }[] = [];
  for (const { sprite, item, pickup } of attachments ?? []) {
    if (sprite) refs.push({ kind: "texture", id: sprite });
    if (item) refs.push({ kind: "item", id: item });
    if (pickup && pickup !== item) refs.push({ kind: "item", id: pickup });
  }
  return refs;
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
export const reference = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
export const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
export const isAttachmentId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9_-]+$/i.test(id);

export function readAttachmentUV(raw: unknown): PropAttachment["anchor"] | undefined {
  if (!object(raw) || !finite(raw.u) || !finite(raw.v)) return;
  return { u: clamp(raw.u, 0, 1), v: clamp(raw.v, 0, 1) };
}

function isWhen(value: unknown): value is AttachmentWhen {
  return value === "day" || value === "dusk" || value === "night" || value === "rain" || value === "snow" ||
    (typeof value === "string" && value.startsWith("flag:") && value.slice(5).trim().length > 0);
}

export function readAttachmentChance(raw: unknown): AttachmentChance | undefined {
  if (!object(raw) || !finite(raw.base)) return;
  const chance: AttachmentChance = { base: clamp(raw.base, 0, 1) };
  if (raw.mods === undefined) return chance;
  if (!Array.isArray(raw.mods)) return;
  chance.mods = [];
  for (const mod of raw.mods) {
    if (!object(mod) || !isWhen(mod.when) || !finite(mod.mul)) return;
    chance.mods.push({ when: mod.when, mul: clamp(mod.mul, 0, 20) });
  }
  return chance;
}

export function readAttachmentRespawn(raw: unknown): PropAttachment["respawn"] {
  if (!object(raw) || !finite(raw.min) || !finite(raw.max)) return;
  return { min: Math.max(0, Math.min(raw.min, raw.max)), max: Math.max(0, raw.min, raw.max) };
}

type AttachmentFields = Omit<PropAttachment, "anchor" | "offsetZ" | "respawn" | "pickup"> & { pickup?: string | null };

export function readAttachmentFields(raw: Record<string, unknown>): AttachmentFields | undefined {
  const { id, pickup, sprite, item, scale, flipX, count, chance } = raw;
  if (!isAttachmentId(id)) return;
  if (pickup !== undefined && pickup !== null && !reference(pickup)) return;
  if (sprite !== undefined && !reference(sprite)) return;
  if (item !== undefined && !reference(item)) return;
  if (scale !== undefined && !finite(scale)) return;
  if (flipX !== undefined && typeof flipX !== "boolean") return;
  if (count !== undefined && !finite(count)) return;

  const att: AttachmentFields = { id };
  if (pickup !== undefined) att.pickup = pickup;
  if (sprite !== undefined) att.sprite = sprite;
  if (item !== undefined) att.item = item;
  if (scale !== undefined) att.scale = clamp(scale, 0.05, 4);
  if (flipX !== undefined) att.flipX = flipX;
  if (count !== undefined) att.count = clamp(Math.floor(count), 1, Number.MAX_SAFE_INTEGER);

  if (chance !== undefined) {
    att.chance = readAttachmentChance(chance);
    if (!att.chance) return;
  }
  return att;
}

function readAttachment(raw: unknown): PropAttachment | undefined {
  if (!object(raw)) return;
  const fields = readAttachmentFields(raw);
  const anchor = readAttachmentUV(raw.anchor);
  const { offsetZ, respawn } = raw;
  if (!fields || fields.pickup === undefined || !anchor || (offsetZ !== undefined && !finite(offsetZ))) return;
  const att: PropAttachment = { ...fields, anchor, pickup: fields.pickup };
  if (offsetZ !== undefined) att.offsetZ = clamp(offsetZ, 0, 0.2);
  if (respawn !== undefined) {
    att.respawn = readAttachmentRespawn(respawn);
    if (!att.respawn) return;
  }
  return att;
}

export function readAttachmentRows<T extends { id: string }>(
  raw: unknown, readRow: (row: unknown) => T | undefined, limit: number,
): T[] | undefined {
  if (!Array.isArray(raw)) return;
  const attachments: T[] = [];
  const ids = new Set<string>();
  for (const row of raw) {
    const att = readRow(row);
    if (!att || ids.has(att.id)) continue;
    attachments.push(att);
    ids.add(att.id);
    if (attachments.length === limit) break;
  }
  return attachments;
}

export function readPropAttachments(raw: unknown): PropAttachment[] | undefined {
  return readAttachmentRows(raw, readAttachment, 12);
}

function matches(when: AttachmentWhen, ctx: AttachmentContext): boolean {
  if (when === "rain" || when === "snow") return ctx[when];
  if (when === "day" || when === "dusk" || when === "night") return ctx.time === when;
  return ctx.flags.has(when.slice(5));
}

export function attachmentChance(att: Pick<PropAttachment, "chance">, ctx: AttachmentContext, chanceMul = 1): number {
  let chance = (att.chance?.base ?? 1) * chanceMul;
  for (const mod of att.chance?.mods ?? []) {
    if (!matches(mod.when, ctx)) continue;
    if (mod.mul === 0) return 0;
    chance *= mod.mul;
  }
  return clamp(chance, 0, 1);
}

// Art dimensions are the unscaled width and height in world units.
export function attachmentLocal(att: PropAttachment, parentW: number, parentH: number, art: { w: number; h: number }) {
  const scale = att.scale ?? 1;
  return {
    x: (att.anchor.u - 0.5) * parentW,
    y: (att.anchor.v - 0.5) * parentH,
    z: att.offsetZ ?? 0.01,
    w: art.w * scale,
    h: art.h * scale,
  };
}
