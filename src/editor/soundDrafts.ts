// Local sound drafts, kept in IndexedDB: the Sounds panel and the unpublished changes list share this store.
import { useSyncExternalStore } from "react";
import { SOUND_MIME, readSoundDefinition } from "../audio/sharedSamples";
import { t } from "../i18n";
import { publishBuiltinSound } from "./builtinSoundDraft";
import { idb } from "./idb";
import { SharedHttpError } from "./sharedAuth";
import { publishSharedSound } from "./sharedSounds";
import type { SoundDraft } from "./soundDraft";

let drafts: readonly SoundDraft[] = [];
let loading: Promise<void> | undefined;
// saved or removed before the load finished must not be overwritten by it
const touched = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };

export const getSoundDrafts = () => drafts;
export function loadSoundDrafts(): Promise<void> {
  loading ??= idb.all<SoundDraft>("soundDrafts").then(saved => {
    drafts = [...drafts, ...saved.filter(draft => !touched.has(draft.id))];
    emit();
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadSoundDrafts().catch(error => console.warn("[sounds] drafts:", error));
  return () => { listeners.delete(listener); };
}
export const useSoundDrafts = () => useSyncExternalStore(subscribe, getSoundDrafts);

export async function saveSoundDraft(draft: SoundDraft) {
  touched.add(draft.id);
  drafts = [...drafts.filter(row => row.id !== draft.id), draft];
  emit();
  await idb.put("soundDrafts", draft);
}
export async function deleteSoundDraft(id: string) {
  await idb.del("soundDrafts", id);
  touched.add(id);
  drafts = drafts.filter(row => row.id !== id);
  emit();
}

/** Publishes a draft and removes it; false when the person said no to the question it asked. */
export async function publishSoundDraft(draft: SoundDraft): Promise<boolean> {
  const definition = readSoundDefinition(draft);
  if (!definition && !draft.builtin?.restore) throw new Error(t("sound.assets.badFile"));
  const audio = async () => {
    if (draft.blob) return draft.blob;
    if (draft.originalUrl && definition) {
      const response = await fetch(draft.originalUrl);
      if (!response.ok) throw new Error(t("assetManager.err.fetch", { url: draft.originalUrl }));
      const original = await response.blob();
      return original.slice(0, original.size, SOUND_MIME[definition.format]);
    }
    throw new Error(t("sound.assets.badFile"));
  };
  try {
    if (draft.builtin) {
      if (!await publishBuiltinSound(draft, definition ?? undefined, audio)) return false;
    } else if (definition) await publishSharedSound(draft.world, draft.id, definition, await audio());
  } catch (error) {
    const mime = error instanceof SharedHttpError && (error.status === 415 || /mime/i.test(error.message));
    throw mime ? new Error(t("sound.assets.mimeError")) : error;
  }
  await deleteSoundDraft(draft.id);
  return true;
}
