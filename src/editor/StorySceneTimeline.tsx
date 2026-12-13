import type { buildTimeline, TimelineItem, TimelineTrack } from "../game/story/storyTimeline";
import { t } from "../i18n";
import { SceneTimelineMarker } from "./SceneTimelineMarker";

const trackLabels = {
  text: "story.player.text",
  image: "story.player.image",
  sound: "story.player.sound",
  camera: "story.player.camera",
  props: "story.player.props",
  system: "story.player.system",
} as const satisfies Record<TimelineTrack, Parameters<typeof t>[0]>;

export const sceneTimeLabel = (ms: number) => t("story.player.time", { seconds: (ms / 1000).toFixed(2) });

function markerLabel({ beat, atMs }: TimelineItem) {
  const label = beat.k === "line" ? beat.text
    : beat.k === "notice" ? t("story.player.previewOnly", { command: `@party ${beat.action} ${beat.who}` })
    : beat.k === "walk" ? t("story.player.previewOnly", { command: `@move ${beat.cells}` })
    : "id" in beat && beat.id ? `@${beat.k} ${beat.id}`
    : beat.k === "glass" ? `@glass ${beat.action} ${beat.cell.x} ${beat.cell.y} ${beat.side}`
    : beat.k === "sun" ? `@sun ${beat.amount}`
    : beat.k === "image" && beat.src ? `@image ${beat.src}`
    : "target" in beat ? `@${beat.k === "hide" && !beat.on ? "show" : beat.k} ${beat.target}`
    : `@${beat.k}`;
  return `${sceneTimeLabel(atMs)} · ${label}`;
}

export function StorySceneTimeline({ timeline, time, jump, select, editable, move }: {
  timeline: ReturnType<typeof buildTimeline>;
  time: number;
  jump: (time: number) => void;
  select?: (index: number) => void;
  editable?: (index: number) => boolean;
  move?: (index: number, deltaMs: number) => void;
}) {
  const { durationMs, tracks } = timeline;
  const position = (ms: number) => `${100 * ms / (durationMs || 1)}%`;
  return <>
    <input type="range" min={0} max={durationMs} step="any" value={time} disabled={!durationMs}
      aria-label={t("story.player.scrubber")} className="w-full accent-amber-400"
      onChange={event => jump(event.currentTarget.valueAsNumber)}/>
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-x-3 gap-y-1 px-2">
      <span/>
      <button type="button" className="flex justify-between border-b border-neutral-600 text-neutral-400"
        aria-label={t("story.player.ruler")} onClick={event => {
          const { left, width } = event.currentTarget.getBoundingClientRect();
          jump(event.detail ? Math.round(durationMs * Math.max(0, Math.min(1, (event.clientX - left) / width))) : 0);
        }}>
        <span>{sceneTimeLabel(0)}</span>
        <span>{sceneTimeLabel(durationMs)}</span>
      </button>
      {(Object.keys(tracks) as TimelineTrack[]).map(track => {
        const groups = new Map<number, TimelineItem[]>();
        for (const item of tracks[track]) {
          const group = groups.get(item.atMs);
          if (group) group.push(item);
          else groups.set(item.atMs, [item]);
        }
        const rows = Math.max(1, ...Array.from(groups.values(), group => group.length));
        return <div key={track} className="col-span-2 grid grid-cols-subgrid">
          <span className="self-center text-neutral-400">{t(trackLabels[track])}</span>
          <div className="relative rounded bg-neutral-900" style={{ height: rows * 16 }}>
            {[...groups].map(([at, items]) => items.map((item, index) => {
              const label = markerLabel(item);
              return <SceneTimelineMarker key={item.index} label={label} at={at} duration={durationMs || 1000}
                top={index * 16} movable={editable?.(item.index) === true}
                select={() => { jump(at); select?.(item.index); }} move={time => move?.(item.index, time - at)}/>;
            }))}
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-amber-400" style={{ left: position(time) }}/>
          </div>
        </div>;
      })}
    </div>
  </>;
}
