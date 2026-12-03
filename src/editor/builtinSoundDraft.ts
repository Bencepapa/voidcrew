import { SAMPLES, sampleUrl, type SampleId } from "../audio/samples";
import { SOUND_MIME, type SharedSample, type SoundDefinition } from "../audio/sharedSamples";
import { builtinMediaDraft } from "../game/builtinMediaState";
import { t } from "../i18n";
import { publishBuiltinMedia } from "./builtinMediaPublish";
import { builtinUpload } from "./sharedBuiltinIndex";
import { builtinSoundWorld } from "./sharedSounds";
import { readSoundFile, type SoundDraft } from "./soundDraft";

export async function reviseBuiltinSound(id: SampleId, remote?: SharedSample, restore = false): Promise<SoundDraft> {
  const builtin = builtinMediaDraft("sounds", id, restore);
  if (!restore && remote) return { ...remote, originalUrl: remote.url, builtin };
  const originalUrl = sampleUrl(id, import.meta.env.BASE_URL);
  const draft: SoundDraft = { id, world: builtinSoundWorld(id), name: t(`sound.sample.${id}`), category: "effect",
    volume: 0.6, rate: 1, originalUrl, builtin };
  if (restore) return draft;
  const response = await fetch(originalUrl);
  if (!response.ok) throw new Error(t("assetManager.err.fetch", { url: originalUrl }));
  const file = new File([await response.blob()], SAMPLES[id].file);
  return { ...draft, ...await readSoundFile(file) };
}

export async function publishBuiltinSound(draft: SoundDraft, definition: SoundDefinition | undefined, audio: () => Promise<Blob>) {
  return publishBuiltinMedia("sounds", draft.id, draft.name, draft.builtin!, async () => {
    if (!definition) throw new Error(t("sound.assets.badFile"));
    const fields = definition.category === "footstep" && definition.order === undefined
      ? { ...definition, order: Date.now() } : definition;
    return { fields, files: [await builtinUpload("sound", await audio(), fields.format, SOUND_MIME[fields.format])] };
  });
}
