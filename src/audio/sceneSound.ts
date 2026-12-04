// One-shot sounds of a story scene (`@sfx id`): a built-in or shared sample, else public/sounds/<id>.mp3.
import { getSoundSettings } from "./engine";
import { sampleSource } from "./samples";

export function playSceneSound(id: string, loop = false): () => void {
  const { volume, muted } = getSoundSettings();
  const source = sampleSource(id, import.meta.env.BASE_URL);
  const audio = new Audio(source?.url ?? `${import.meta.env.BASE_URL}sounds/${id}.mp3`);
  audio.loop = loop;
  audio.volume = muted ? 0 : Math.min(1, volume * (source?.gain ?? 1));
  let stopped = false;
  const unlock = () => { if (!stopped) start(); };
  const start = () => {
    audio.play().catch((error) => {
      // a page just loaded may not play before the first touch: a loop starts then
      if (error.name === "NotAllowedError" && loop) window.addEventListener("pointerdown", unlock, { once: true });
      // (stopped before it began: not a fault)
      else if (error.name !== "AbortError") console.warn(`[story] @sfx ${id}:`, error);
    });
  };
  start();
  return () => {
    stopped = true;
    window.removeEventListener("pointerdown", unlock);
    audio.pause();
  };
}
