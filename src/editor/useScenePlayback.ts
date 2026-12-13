// The scene player's clock and preview stage, shared by the small player and the scene editor.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { playSceneSound } from "../audio/sceneSound";
import { createSceneBackdropSampler } from "../game/story/sceneBackdrop";
import { createScenePreviewStage } from "../game/story/sceneStage";
import { sceneBeatTimes, sceneStateAt, isSceneMove, type SceneBeat } from "../game/story/storyScene";
import { buildTimeline } from "../game/story/storyTimeline";
import { attachScenePreviewCanvas } from "../render/viewport/scenePreviewFrame";

/** A new beat list samples `startAt` silently, with a cleared preview stage. */
export function useScenePlayback(beats: readonly SceneBeat[], startAt = 0) {
  const timeline = useMemo(() => buildTimeline({ scene: beats }), [beats]);
  const backdropAt = useMemo(() => createSceneBackdropSampler(beats), [beats]);
  const cues = useMemo(() => {
    const times = sceneBeatTimes(beats);
    return {
      times,
      moves: beats.flatMap((beat, i) => isSceneMove(beat) ? [times[i]] : []),
      sounds: beats.flatMap((beat, i) => beat.k === "sfx" ? [{ time: times[i], id: beat.id }] : []),
      steps: [...new Set(times)],
    };
  }, [beats]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [staged, setStaged] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [run, setRun] = useState(0);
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

  /** Stand at `next` at once: moves already finished, sounds before it not played. */
  function jump(next: number) {
    setPlaying(false);
    stopSounds();
    stage.clear();
    const sound = cues.sounds.findIndex(cue => cue.time >= next);
    progress.current = { time: next, move: 0, sound: sound < 0 ? cues.sounds.length : sound };
    setRun(value => value + 1);
    show(next);
  }

  /** Jump to `at`, then play on at normal speed. */
  function playFrom(at: number) {
    jump(Math.min(at, durationMs));
    setSpeed(1);
    setPlaying(true);
  }

  function stop() {
    setPlaying(false);
    setStaged(false);
    stopSounds();
    stage.clear();
    progress.current = { time: 0, move: 0, sound: 0 };
    setTime(0);
  }

  const priorBeats = useRef(beats);
  useLayoutEffect(() => {
    const detach = attachScenePreviewCanvas(canvas.current!);
    if (startAt > 0 || priorBeats.current !== beats) jump(Math.min(startAt, durationMs));
    priorBeats.current = beats;
    return () => {
      detach?.();
      stage.clear();
      stopSounds();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, beats]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, run, speed, cues, durationMs, stage]);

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
  return { timeline, backdropAt, cues, time, playing, staged, speed, setSpeed, canvas, cursor, durationMs,
    jump, playFrom, stop, toggle, previous, next };
}
