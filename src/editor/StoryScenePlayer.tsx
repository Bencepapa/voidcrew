import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { playSceneSound } from "../audio/sceneSound";
import { StorySceneBackdrop, StorySceneLine } from "../components/StoryScenePresentation";
import { createSceneBackdropSampler } from "../game/story/sceneBackdrop";
import { createScenePreviewStage } from "../game/story/sceneStage";
import { sceneBeatTimes, sceneStateAt, isSceneMove, type SceneBeat } from "../game/story/storyScene";
import { buildTimeline } from "../game/story/storyTimeline";
import { t } from "../i18n";
import { attachScenePreviewCanvas } from "../render/viewport/scenePreviewFrame";
import { StorySceneTimeline, sceneTimeLabel } from "./StorySceneTimeline";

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
  const timeline = useMemo(() => buildTimeline({ scene: beats }), [beats]);
  const backdropAt = useMemo(() => createSceneBackdropSampler(beats), [beats]);
  const cues = useMemo(() => {
    const times = sceneBeatTimes(beats);
    return {
      moves: beats.flatMap((beat, i) => isSceneMove(beat) ? [times[i]] : []),
      sounds: beats.flatMap((beat, i) => beat.k === "sfx" ? [{ time: times[i], id: beat.id }] : []),
      steps: [...new Set(times)],
    };
  }, [beats]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [staged, setStaged] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [stage] = useState(createScenePreviewStage);
  const progress = useRef({ time: 0, move: 0, sound: 0 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const stops = useRef<(() => void)[]>([]);
  const cursor = useMemo(() => sceneStateAt(beats, time), [beats, time]);
  const { durationMs } = timeline;

  function stopSounds() {
    stops.current.splice(0).forEach(stop => stop());
  }

  function show(next: number) {
    const head = progress.current;
    const { moves } = sceneStateAt(beats, next);
    for (; head.move < moves.length; head.move++) stage.move(moves[head.move], cues.moves[head.move]);
    head.time = next;
    stage.show(next);
    setStaged(true);
    setTime(next);
  }

  function jump(next: number) {
    setPlaying(false);
    stopSounds();
    stage.clear();
    const sound = cues.sounds.findIndex(cue => cue.time >= next);
    progress.current = { time: next, move: 0, sound: sound < 0 ? cues.sounds.length : sound };
    show(next);
  }

  function stop() {
    setPlaying(false);
    setStaged(false);
    stopSounds();
    stage.clear();
    progress.current = { time: 0, move: 0, sound: 0 };
    setTime(0);
  }

  useLayoutEffect(() => {
    const detach = attachScenePreviewCanvas(canvas.current!);
    return () => {
      detach?.();
      stage.clear();
      stopSounds();
    };
  }, [stage]);

  useEffect(() => {
    if (playing && cursor.ambient) return playSceneSound(cursor.ambient, true);
  }, [playing, cursor.ambient]);

  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const offset = progress.current.time;
    let frame = 0;
    const tick = (now: number) => {
      const next = Math.min(durationMs, Math.max(progress.current.time, offset + (now - start) * speed));
      show(next);
      const head = progress.current;
      while (head.sound < cues.sounds.length && cues.sounds[head.sound].time <= next) {
        stops.current.push(playSceneSound(cues.sounds[head.sound++].id));
      }
      if (next < durationMs) frame = requestAnimationFrame(tick);
      else {
        stage.clear();
        head.move = 0;
        setStaged(false);
        setPlaying(false);
      }
    };
    tick(start);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, cues, durationMs, stage]);

  function toggle() {
    if (playing) {
      setPlaying(false);
      stopSounds();
    } else {
      if (!staged && time === durationMs) jump(0);
      setPlaying(true);
    }
  }

  const nextIndex = cues.steps.findIndex(at => at >= time);
  const previous = nextIndex === 0 ? undefined : cues.steps.at(nextIndex < 0 ? -1 : nextIndex - 1);
  const next = cues.steps.find(at => at > time);
  const title = t("story.player.title");
  return <section aria-label={title} className="flex flex-col gap-2 rounded border border-neutral-800 p-3 text-xs">
    <strong className="text-sm">{title}</strong>
    <div className="relative flex aspect-video flex-col justify-end overflow-hidden rounded bg-black p-2">
      <canvas ref={canvas} aria-label={t("story.player.view")} className="absolute inset-0 h-full w-full object-contain"/>
      <StorySceneBackdrop beats={beats} cursor={cursor} frame={backdropAt(time)}/>
      {cursor.line && <StorySceneLine shown={cursor.line} name={name}/>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} onClick={toggle}>{t(playing ? "story.player.pause" : "story.player.play")}</button>
      <button type="button" className={button} disabled={!staged && time === 0 && !playing} onClick={stop}>{t("story.player.stop")}</button>
      <button type="button" className={button} disabled={previous === undefined} onClick={() => previous !== undefined && jump(previous)}>{t("story.player.previous")}</button>
      <button type="button" className={button} disabled={next === undefined} onClick={() => next !== undefined && jump(next)}>{t("story.player.next")}</button>
      <select aria-label={t("story.player.speed")} className={button} value={speed} onChange={event => setSpeed(Number(event.currentTarget.value))}>
        <option value={1}>{t("story.player.normal")}</option>
        <option value={2}>{t("story.player.double")}</option>
      </select>
      <span className="ml-auto tabular-nums text-neutral-300">{sceneTimeLabel(time)} / {sceneTimeLabel(durationMs)}</span>
    </div>
    <StorySceneTimeline timeline={timeline} time={time} jump={jump}/>
  </section>;
}
