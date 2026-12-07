import { readPerchTags } from "./perches";
import { readAttachmentChance, readAttachmentRespawn, type AttachmentChance, type PropAttachment } from "./propAttachments";

export interface CreatureSpawnSpec {
  actor: string;
  tags?: string[];
  chance: AttachmentChance;
  max: number;
  respawn?: PropAttachment["respawn"];
}

export const MAX_CREATURE_COUNT = Number.MAX_SAFE_INTEGER;

function readSpawn(raw: unknown, hasActor: (id: string) => boolean): CreatureSpawnSpec | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const { actor, tags, chance, max, respawn } = raw as Record<string, unknown>;
  if (typeof actor !== "string" || !hasActor(actor) || typeof max !== "number" || !Number.isFinite(max)) return;
  const cleanChance = readAttachmentChance(chance);
  const cleanTags = readPerchTags(tags);
  const cleanRespawn = readAttachmentRespawn(respawn);
  if (!cleanChance || (tags !== undefined && !cleanTags) || (respawn !== undefined && !cleanRespawn)) return;
  return {
    actor,
    ...(cleanTags && { tags: cleanTags }),
    chance: cleanChance,
    max: Math.min(MAX_CREATURE_COUNT, Math.max(0, Math.floor(max))),
    ...(cleanRespawn && { respawn: cleanRespawn }),
  };
}

export function readCreatureSpawns(raw: unknown, hasActor: (id: string) => boolean): CreatureSpawnSpec[] | undefined {
  if (!Array.isArray(raw)) return;
  const rows = raw.flatMap(value => {
    const row = readSpawn(value, hasActor);
    return row ? [row] : [];
  });
  return rows.length ? rows : undefined;
}
