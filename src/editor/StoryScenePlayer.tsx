import { useState } from "react";
import { StorySceneBackdrop, StorySceneLine } from "../components/StoryScenePresentation";
import type { SceneBeat } from "../game/story/storyScene";
import { t } from "../i18n";
import { StorySceneTimeline, sceneTimeLabel } from "./StorySceneTimeline";
import { useScenePlayback } from "./useScenePlayback";

const button = "rounded border border-neutral-700 bg-neutral-800 px-2 py-1 hover:bg-neutral-700 disabled:opacity-40";

interface PlayerProps {
  beats: readonly SceneBeat[];
  name: (id: string) => string;
}

export function StoryScenePlayer(props: PlayerProps) {
  const [source, setSource] = useState({ beats: props.beats, revision: 0 });
  if (source.beats !== props.beats) setSource({ beats: props.beats, revision: source.revision + 1 });
  return <ScenePlayback key={source.revision} {...props}/>;
}

function ScenePlayback({ beats, name }: PlayerProps) {
  const player = useScenePlayback(beats);
  const { time, playing, staged, durationMs, previous, next, cursor, jump } = player;
  const title = t("story.player.title");
  return <section aria-label={title} className="flex flex-col gap-2 rounded border border-neutral-800 p-3 text-xs">
    <strong className="text-sm">{title}</strong>
    <div className="relative flex aspect-video flex-col justify-end overflow-hidden rounded bg-black p-2">
      <canvas ref={player.canvas} aria-label={t("story.player.view")} className="absolute inset-0 h-full w-full object-contain"/>
      <StorySceneBackdrop beats={beats} cursor={cursor} frame={player.backdropAt(time)}/>
      {cursor.line && <StorySceneLine shown={cursor.line} name={name}/>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} onClick={player.toggle}>{t(playing ? "story.player.pause" : "story.player.play")}</button>
      <button type="button" className={button} disabled={!staged && time === 0 && !playing} onClick={player.stop}>{t("story.player.stop")}</button>
      <button type="button" className={button} disabled={previous === undefined} onClick={() => previous !== undefined && jump(previous)}>{t("story.player.previous")}</button>
      <button type="button" className={button} disabled={next === undefined} onClick={() => next !== undefined && jump(next)}>{t("story.player.next")}</button>
      <select aria-label={t("story.player.speed")} className={button} value={player.speed} onChange={event => player.setSpeed(Number(event.currentTarget.value))}>
        <option value={1}>{t("story.player.normal")}</option>
        <option value={2}>{t("story.player.double")}</option>
      </select>
      <span className="ml-auto tabular-nums text-neutral-300">{sceneTimeLabel(time)} / {sceneTimeLabel(durationMs)}</span>
    </div>
    <StorySceneTimeline timeline={player.timeline} time={time} jump={jump}/>
  </section>;
}
