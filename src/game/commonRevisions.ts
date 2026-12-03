import type { BuiltinLedgerEntry } from "./builtinTextureIndex";
import { readCommonDefinition, revisionNumbers, type CommonKind, type SharedDialogueDefinition } from "./sharedContent";
import type { ShopDef } from "./shop";
import { isStoryTwee } from "./story/storySources";
import type { WorldId } from "./worlds";

export type CommonDefinition<K extends CommonKind> = { dialogue: SharedDialogueDefinition; story: SharedDialogueDefinition; shop: ShopDef }[K];
export interface CommonRevision { rev: number; publishedAt?: string }
export interface CommonListEntry { name: string; created_at?: string | null }
export interface CommonBaseline { entry?: BuiltinLedgerEntry; rev?: number }

export const commonLedgerKey = (file: string) => "common:" + file;
export const commonFile = (kind: CommonKind, id: string, world?: WorldId) =>
  kind === "story" ? (world ? `src/story/published/${world}/${id}.twee` : `src/story/${id}.twee`)
    : kind === "dialogue" ? `src/dialogues/${id}.twee` : `src/shops/${id}.json`;

const validTime = (time: unknown): time is string => typeof time === "string" && Number.isFinite(Date.parse(time));
export const laterThan = (time: unknown, base: string) => validTime(time) && Date.parse(time) > Date.parse(base);

/** A normal pulled file is compared by revision. A hand edit returns it to timestamp comparison. */
export function commonRevisionWins(remote: CommonRevision, base?: CommonBaseline): boolean {
  if (base?.rev !== undefined && !base.entry?.repoEdited) return remote.rev > base.rev;
  return !base?.entry || laterThan(remote.publishedAt, base.entry.changedAt);
}

/** A world copy masks a global story only while the latter is no newer. */
export function useWorldStory(repo?: BuiltinLedgerEntry, world?: BuiltinLedgerEntry): boolean {
  return !repo || !!world && !laterThan(repo.changedAt, world.changedAt);
}

export async function readCommonRevision<K extends CommonKind>(
  kind: K, id: string, rows: readonly CommonListEntry[], getMeta: (rev: number) => Promise<unknown>, base?: CommonBaseline,
  getTime?: (rev: number) => Promise<unknown>,
): Promise<(CommonRevision & { definition: CommonDefinition<K> }) | undefined> {
  const times = new Map(rows.map(row => [row.name, row.created_at]));
  for (const rev of revisionNumbers(rows)) {
    if (base?.rev !== undefined && !base.entry?.repoEdited && rev <= base.rev) return;
    const meta = await getMeta(rev);
    const definition = readCommonDefinition(kind, meta, id);
    if (!definition || kind === "story" && !("twee" in definition && isStoryTwee(definition.twee))) continue;
    const listed = times.get("r" + rev);
    const recorded = (meta as { publishedAt?: unknown }).publishedAt;
    let publishedAt = validTime(listed) ? listed : validTime(recorded) ? recorded : undefined;
    // Older revisions carry no date. Ask for the file's own one only when it decides against a repo file.
    if (!publishedAt && base?.entry && (base.rev === undefined || base.entry.repoEdited)) {
      const created = await getTime?.(rev);
      if (validTime(created)) publishedAt = created;
    }
    const remote = { rev, publishedAt, definition: definition as CommonDefinition<K> };
    // Stop at the same valid head even when it loses. An older revision must not resurface.
    return commonRevisionWins(remote, base) ? remote : undefined;
  }
}

export interface CommonDraftBase { hash?: string; startedAt: number; restore?: boolean }

export function commonDraftChanged(draft: { updated: number; builtin?: CommonDraftBase }, repo?: BuiltinLedgerEntry) {
  if (!repo) return false;
  const { builtin } = draft;
  return builtin?.hash ? builtin.hash !== repo.hash : Date.parse(repo.changedAt) > (builtin?.startedAt ?? draft.updated);
}
