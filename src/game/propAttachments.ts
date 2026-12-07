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

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const reference = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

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

function readAttachment(raw: unknown): PropAttachment | undefined {
  if (!object(raw)) return;
  const { id, anchor, pickup, sprite, item, scale, offsetZ, flipX, count, chance, respawn } = raw;
  if (typeof id !== "string" || !/^[a-z0-9_-]+$/i.test(id)) return;
  if (!object(anchor) || !finite(anchor.u) || !finite(anchor.v)) return;
  if (pickup !== null && !reference(pickup)) return;

  const att: PropAttachment = { id, anchor: { u: clamp(anchor.u, 0, 1), v: clamp(anchor.v, 0, 1) }, pickup };
  if (sprite !== undefined && !reference(sprite)) return;
  if (item !== undefined && !reference(item)) return;
  if (scale !== undefined && !finite(scale)) return;
  if (offsetZ !== undefined && !finite(offsetZ)) return;
  if (flipX !== undefined && typeof flipX !== "boolean") return;
  if (count !== undefined && !finite(count)) return;
  if (sprite !== undefined) att.sprite = sprite;
  if (item !== undefined) att.item = item;
  if (scale !== undefined) att.scale = clamp(scale, 0.05, 4);
  if (offsetZ !== undefined) att.offsetZ = clamp(offsetZ, 0, 0.2);
  if (flipX !== undefined) att.flipX = flipX;
  if (count !== undefined) att.count = clamp(Math.floor(count), 1, Number.MAX_SAFE_INTEGER);

  if (chance !== undefined) {
    att.chance = readAttachmentChance(chance);
    if (!att.chance) return;
  }
  if (respawn !== undefined) {
    att.respawn = readAttachmentRespawn(respawn);
    if (!att.respawn) return;
  }
  return att;
}

export function readPropAttachments(raw: unknown): PropAttachment[] | undefined {
  if (!Array.isArray(raw)) return;
  const attachments: PropAttachment[] = [];
  const ids = new Set<string>();
  for (const row of raw) {
    const att = readAttachment(row);
    if (!att || ids.has(att.id)) continue;
    attachments.push(att);
    ids.add(att.id);
    if (attachments.length === 12) break;
  }
  return attachments;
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
