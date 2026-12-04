// One-shot sounds of a story scene (`@sfx id`): a built-in or shared sample, else public/sounds/<id>.mp3.
import { getSoundSettings } from "./engine";
import { sampleSource } from "./samples";

export function playSceneSound(id: string, loop = false): () => void {
  const { volume, muted } = getSoundSettings();
  const source = sampleSource(id, import.meta.env.BASE_URL);
  const audio = new Audio(source?.url ?? `${import.meta.env.BASE_URL}sounds/${id}.mp3`);
  audio.loop = loop;
  audio.volume = muted ? 0 : Math.min(1, volume * (source?.gain ?? 1));
  // (stopped before it began: not a fault)
  audio.play().catch((error) => { if (error.name !== "AbortError") console.warn(`[story] @sfx ${id}:`, error); });
  return () => audio.pause();
}
