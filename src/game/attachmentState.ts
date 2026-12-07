import type { AttachmentContext } from "./mapEnvironment";
import { attachmentChance, type PropAttachment } from "./propAttachments";
import { roll } from "./variation";

export interface AttachmentRecord {
  present: boolean;
  cycle: number;
  pickedAt?: number;
  nextAt?: number;
}

export interface AttachmentEntry {
  att: PropAttachment;
  chanceMul?: number;
}

export interface AttachmentState {
  records: Map<string, AttachmentRecord>;
  // Only entries for present props on the active level are supplied here.
  entries: ReadonlyMap<string, AttachmentEntry>;
}

export function attachmentKey(scope: string, propIndex: number, attId: string): string {
  return `${scope}|att ${propIndex}:${attId}`;
}

function respawnAt(att: PropAttachment, key: string, cycle: number, from: number): number | undefined {
  if (att.pickup === null || !att.respawn) return;
  const { min, max } = att.respawn;
  return from + (min + (max - min) * roll(`${key}#t${cycle}`)) * 60_000;
}

export function initialAttachment(key: string, { att, chanceMul }: AttachmentEntry, now: number, ctx: AttachmentContext): AttachmentRecord {
  const present = roll(`${key}#0`) < attachmentChance(att, ctx, chanceMul);
  const nextAt = present ? undefined : respawnAt(att, key, 0, now);
  return nextAt === undefined ? { present, cycle: 0 } : { present, cycle: 0, nextAt };
}

export function pick(state: AttachmentState, key: string, now: number): boolean {
  const entry = state.entries.get(key);
  const record = state.records.get(key);
  if (!entry || entry.att.pickup === null || !record?.present) return false;
  const nextAt = respawnAt(entry.att, key, record.cycle, now);
  const picked = { present: false, cycle: record.cycle, pickedAt: now };
  state.records.set(key, nextAt === undefined ? picked : { ...picked, nextAt });
  return true;
}

export function tickAttachments(state: AttachmentState, now: number, ctx: AttachmentContext): void {
  for (const [key, { att, chanceMul }] of state.entries) {
    const record = state.records.get(key);
    if (!record || record.present || record.nextAt === undefined || now < record.nextAt || att.pickup === null) continue;

    const cycle = record.cycle + 1;
    const present = roll(`${key}#${cycle}`) < attachmentChance(att, ctx, chanceMul);
    // Keep elapsed time on the schedule while processing at most one roll per tick.
    const nextAt = present ? undefined : respawnAt(att, key, cycle, record.nextAt);
    const updated: AttachmentRecord = { present, cycle };
    if (record.pickedAt !== undefined) updated.pickedAt = record.pickedAt;
    if (nextAt !== undefined) updated.nextAt = nextAt;
    state.records.set(key, updated);
  }
}
