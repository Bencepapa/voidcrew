import { useSyncExternalStore } from "react";
import { isSharedSampleId, readSoundDefinition, registerSharedSamples, sharedSamples, subscribeSharedSamples, type SoundDefinition } from "../audio/sharedSamples";
import { bundledSounds } from "../game/sharedBuiltins";
import type { WorldId } from "../game/worlds";
import { loadDefinitions, publishDefinition } from "./sharedDefinitions";

export const useSharedSounds = () => useSyncExternalStore(subscribeSharedSamples, sharedSamples);

const soundFile = (definition: SoundDefinition) => `sound.${definition.format}`;

export function installBundledSounds() {
  registerSharedSamples(Object.entries(bundledSounds).flatMap(([id, entry]) => {
    if (!isSharedSampleId(id) || !Number.isSafeInteger(entry.rev) || entry.rev < 1) return [];
    const definition = readSoundDefinition(entry.definition);
    if (!definition) return [];
    const world = id.startsWith("fantasy_") ? "fantasy" : "scifi";
    return [{
      ...definition, id, world,
      url: `${import.meta.env.BASE_URL}shared-sounds/${id}/r${entry.rev}/${soundFile(definition)}`,
    }];
  }));
}

const readSharedSound = (raw: unknown, base: string) => {
  const definition = readSoundDefinition(raw);
  if (definition) return { ...definition, url: base + soundFile(definition) };
};

export async function loadSharedSounds(world: WorldId, init?: RequestInit, only?: ReadonlySet<string>) {
  const definitions = await loadDefinitions(world, "sound", readSharedSound, init, only);
  registerSharedSamples([...definitions].map(([id, definition]) => ({ ...definition, id, world })));
}

/** The world's footstep sounds (for the default and the snow / water choices), without the rest of the sound list. */
export async function loadSharedFootstepSounds(world: WorldId, init?: RequestInit) {
  const definitions = await loadDefinitions(world, "sound", readSharedSound, init);
  registerSharedSamples([...definitions].flatMap(([id, definition]) =>
    definition.category === "footstep" ? [{ ...definition, id, world }] : []));
}

export async function publishSharedSound(world: WorldId, id: string, definition: SoundDefinition, blob: Blob) {
  // the first publish stamps the sound's age: the world's oldest floor footstep is the default (see audio/footsteps.ts)
  const stamped: SoundDefinition = definition.category === "footstep" && definition.order === undefined
    ? { ...definition, order: Date.now() } : definition;
  const name = soundFile(stamped);
  const base = await publishDefinition(world, "sound", id, stamped, [{ name, blob }]);
  registerSharedSamples([{ ...stamped, id, world, url: base + name }]);
}
