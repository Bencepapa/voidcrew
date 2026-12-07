import type { CommonDraftBase } from "../game/commonRevisions";
// Local dialogue libraries (one .twee file each), kept in IndexedDB like the other local drafts.
import { useSyncExternalStore } from "react";
import type { WorldId } from "../game/worlds";
import { idb } from "./idb";

export interface DialogueDraft { id: string; name: string; twee: string; updated: number; world?: WorldId; builtin?: CommonDraftBase }
type StoredDraft = DialogueDraft & { fileId?: string };
export const dialogueDraftKey = (id: string, world?: WorldId) => world ? `${world}/${id}` : id;
const keyOf = (draft: DialogueDraft) => dialogueDraftKey(draft.id, draft.world);
const byName = (a: DialogueDraft, b: DialogueDraft) => a.name.localeCompare(b.name);

let drafts: readonly DialogueDraft[] = [];
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const subscribeDialogueDrafts = subscribe;
export const getDialogueDrafts = () => drafts;
export const useDialogueDrafts = () => useSyncExternalStore(subscribe, getDialogueDrafts);

// removed before the first load finished must not come back from it
const removed = new Set<string>();
export const dialogueDraftsReady = (async () => {
  try {
    const saved = await idb.all<StoredDraft>("dialogueDrafts");
    const have = new Set(drafts.map(keyOf));
    drafts = [...drafts, ...saved.filter(d => !have.has(d.id) && !removed.has(d.id))
      .map(({ fileId, ...draft }) => ({ ...draft, id: fileId ?? draft.id }))].sort(byName);
    emit();
  } catch { /* no IndexedDB: the libraries stay for this page only */ }
})();

/** "My Dialogues v2.twee" -> "my-dialogues-v2" */
export function dialogueSlug(fileName: string): string {
  const base = fileName.replace(/\.[^./\\]+$/, "").normalize("NFD").replace(/[̀-ͯ]/g, "");
  return base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "dialogue";
}

export async function saveDialogueDraft(draft: DialogueDraft): Promise<void> {
  const key = keyOf(draft);
  // Keep the existing session-only behavior if a browser has no IndexedDB.
  removed.delete(key);
  drafts = [...drafts.filter(d => keyOf(d) !== key), draft].sort(byName);
  emit();
  await idb.put("dialogueDrafts", draft.world ? { ...draft, id: key, fileId: draft.id } : draft);
}

export async function deleteDialogueDraft(id: string, world?: WorldId): Promise<void> {
  const key = dialogueDraftKey(id, world);
  removed.add(key);
  drafts = drafts.filter(d => keyOf(d) !== key);
  emit();
  await idb.del("dialogueDrafts", key);
}
