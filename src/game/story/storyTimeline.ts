import { sceneBeatTimes, type SceneBeat } from "./storyScene";

export { applyEdit, type StoryTimelineEdit } from "./storyTimelineSource";

const trackFor = {
  line: "text",
  image: "image",
  sfx: "sound", ambient: "sound",
  camera: "camera", glow: "camera", blur: "camera", sun: "camera",
  object: "props", hide: "props",
  black: "system", clear: "system", walk: "system", place: "system", notice: "system", glass: "system", approach: "system",
} as const;

export type TimelineTrack = (typeof trackFor)[keyof typeof trackFor];
export interface TimelineItem {
  index: number;
  track: TimelineTrack;
  atMs: number;
  durMs?: number;
  beat: Exclude<SceneBeat, { k: "wait" }>;
}

export function buildTimeline(passage: { scene?: readonly SceneBeat[] }) {
  const tracks: Record<TimelineTrack, TimelineItem[]> = {
    text: [], image: [], sound: [], camera: [], props: [], system: [],
  };
  const beats = passage.scene ?? [];
  const times = sceneBeatTimes(beats);
  let durationMs = 0;
  for (const [index, beat] of beats.entries()) {
    const atMs = times[index];
    if (beat.k === "wait") {
      durationMs = Math.max(durationMs, atMs + beat.ms);
      continue;
    }
    const track = trackFor[beat.k];
    const durMs = "ms" in beat ? beat.ms : undefined;
    tracks[track].push({ index, track, atMs, ...(durMs !== undefined && { durMs }), beat });
    durationMs = Math.max(durationMs, atMs + (durMs ?? 0));
  }
  return { tracks, durationMs };
}
