import { sceneBeatTimes, type SceneBeat } from "./storyScene";

export interface SceneBackdropFrame {
  under?: string;
  underOpacity: number;
  imageOpacity: number;
  blackOpacity: number;
}

const progress = (elapsed: number, duration: number) => duration > 0 ? Math.min(1, elapsed / duration) : 1;

export function createSceneBackdropSampler(beats: readonly SceneBeat[]) {
  const times = sceneBeatTimes(beats);
  const pictures = beats.flatMap((beat, i) => beat.k === "image" ? [{ at: times[i], src: beat.src, ms: beat.ms }] : []);
  const fades = beats.flatMap((beat, i) => beat.k === "black" ? [{ at: times[i], to: Number(beat.on), ms: beat.ms }] : []);
  return (time: number): SceneBackdropFrame => {
    let image: string | undefined;
    let under: string | undefined;
    let imageOpacity = 1;
    let underOpacity = 0;
    for (const picture of pictures) {
      if (picture.at > time) break;
      if (image === picture.src) continue;
      under = image;
      image = picture.src;
      const k = progress(time - picture.at, picture.ms);
      imageOpacity = k;
      underOpacity = image ? 1 : 1 - k;
    }
    let from = 0, to = 0, at = 0, ms = 0;
    const opacityAt = (timeMs: number) => from + (to - from) * progress(timeMs - at, ms);
    for (const fade of fades) {
      if (fade.at > time) break;
      if (fade.to === to) continue;
      from = opacityAt(fade.at);
      ({ to, at, ms } = fade);
    }
    return { under, imageOpacity, underOpacity, blackOpacity: opacityAt(time) };
  };
}
