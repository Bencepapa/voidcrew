import { builtinMediaBaseline } from "../game/builtinMediaState";
import { subscribeBuiltinIndex } from "../game/builtinIndexState";
import type { BuiltinSound } from "../game/builtinMediaIndex";
import { SAMPLE_IDS } from "../audio/samples";
import { useSyncExternalStore } from "react";
import { isSharedSampleId, readSoundDefinition, registerSharedSamples, replaceBuiltinSamples, sharedSample, sharedSamples, subscribeSharedSamples, type SoundDefinition } from "../audio/sharedSamples";
import { bundledSounds } from "../game/sharedBuiltins";
import type { WorldId } from "../game/worlds";
import { loadDefinitions, publishDefinition } from "./sharedDefinitions";

export const useSharedSounds = () => useSyncExternalStore(subscribeSharedSamples, sharedSamples);

const soundFile = (definition: SoundDefinition) => `sound.${definition.format}`;

export const builtinSoundWorld = (id: string): WorldId => /^(birds-|goblin-)/.test(id) ? "fantasy" : "scifi";

function installBuiltinOverrides() {
  replaceBuiltinSamples(SAMPLE_IDS.flatMap(id => {
    const { entry, url } = builtinMediaBaseline("sounds", id, import.meta.env.BASE_URL);
    if (!entry) return [];
    const { files, rev, publishedAt: _publishedAt, ...fields } = entry as BuiltinSound;
    return [{ ...fields, rev, id, world: builtinSoundWorld(id), url: url("sound", files.sound) }];
  }));
}

export function installBundledSounds() {
  installBuiltinOverrides();
  subscribeBuiltinIndex(installBuiltinOverrides);
  registerSharedSamples(Object.entries(bundledSounds).flatMap(([id, entry]) => {
    if (!isSharedSampleId(id) || !Number.isSafeInteger(entry.rev) || entry.rev < 1) return [];
    const definition = readSoundDefinition(entry.definition);
    if (!definition) return [];
    const world = id.startsWith("fantasy_") ? "fantasy" : "scifi";
    return [{
      ...definition, id, world, rev: entry.rev,
      url: `${import.meta.env.BASE_URL}shared-sounds/${id}/r${entry.rev}/${soundFile(definition)}`,
    }];
  }));
}

const knownRevision = (id: string) => sharedSample(id)?.rev ?? 0;

const readSharedSound = (raw: unknown, base: string) => {
  const definition = readSoundDefinition(raw);
  if (definition) return { ...definition, rev: Number(/\/r(\d+)\/$/.exec(base)?.[1]), url: base + soundFile(definition) };
};

export async function loadSharedSounds(world: WorldId, init?: RequestInit, only?: ReadonlySet<string>) {
  const definitions = await loadDefinitions(world, "sound", readSharedSound, init, only, knownRevision);
  registerSharedSamples([...definitions].map(([id, definition]) => ({ ...definition, id, world })));
}

/** The world's footstep sounds (for the default and the snow / water choices), without the rest of the sound list. */
export async function loadSharedFootstepSounds(world: WorldId, init?: RequestInit) {
  const definitions = await loadDefinitions(world, "sound", readSharedSound, init, undefined, knownRevision);
  registerSharedSamples([...definitions].flatMap(([id, definition]) =>
    definition.category === "footstep" || sharedSample(id) ? [{ ...definition, id, world }] : []));
}

export async function publishSharedSound(world: WorldId, id: string, definition: SoundDefinition, blob: Blob) {
  // the first publish stamps the sound's age: the world's oldest floor footstep is the default (see audio/footsteps.ts)
  const stamped: SoundDefinition = definition.category === "footstep" && definition.order === undefined
    ? { ...definition, order: Date.now() } : definition;
  const name = soundFile(stamped);
  const base = await publishDefinition(world, "sound", id, stamped, [{ name, blob }]);
  const published = readSharedSound(stamped, base);
  if (published) registerSharedSamples([{ ...published, id, world }]);
}
