// "Jelenetszerkesztő": a full-screen view of a story file's `@scene` passages. Center: the scene preview; right: the
// twee source; left: passages and the current beat's fields; bottom: the timeline and controls.
import { useEffect, useMemo, useRef, useState } from "react";
import { StorySceneBackdrop, StorySceneLine } from "../components/StoryScenePresentation";
import { crewOf } from "../game/crew";
import { knownCrew } from "../game/party";
import { sceneBeatAtTime, sceneBeatForLine, sceneBeatLines } from "../game/story/sceneSourceLines";
import { buildStoryFromSources } from "../game/story/storyBundle";
import { createStoryPreview, previewInitialState } from "../game/story/storyPreview";
import type { SceneBeat } from "../game/story/storyScene";
import { mergeStorySources } from "../game/story/storySources";
import { debugPassage, readTweeSource } from "../game/story/storyTweeSource";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { SceneCodePane } from "./SceneCodePane";
import { SceneTimelineEditFields } from "./SceneTimelineEditFields";
import { StorySceneTimeline, sceneTimeLabel } from "./StorySceneTimeline";
import { useScenePlayback } from "./useScenePlayback";

const button = "rounded border border-neutral-700 bg-neutral-800 px-2 py-1 hover:bg-neutral-700 disabled:opacity-40";

export interface SceneEditorProps {
  world: WorldId;
  fileId: string;
  /** the world's story sources; this file's text replaces its own entry */
  sources: readonly { id: string; twee: string }[];
  twee: string;
  readOnly?: boolean;
  onSave: (twee: string) => void;
  onClose: () => void;
}

const isScene = (body: readonly string[]) => body.some(line => /^\s*@scene\b/i.test(line));

export function SceneEditor({ world, fileId, sources, twee, readOnly, onSave, onClose }: SceneEditorProps) {
  const [text, setText] = useState(twee);
  const [built, setBuilt] = useState(twee);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => {
    if (text === built) return;
    const timer = setTimeout(() => {
      setBuilt(text);
      if (!readOnly) save.current(text);
    }, 400);
    return () => clearTimeout(timer);
  }, [text, built, readOnly]);

  const passages = useMemo(() => readTweeSource(built).passages.filter(p => !debugPassage(p) && p.name !== "StoryData"), [built]);
  const scenes = passages.filter(p => isScene(p.body));
  const [picked, setPicked] = useState("");
  const passage = passages.find(p => p.name === picked) ?? scenes[0];

  const bundle = useMemo(() => buildStoryFromSources(mergeStorySources(sources, [{ id: fileId, twee: built }]),
    { crew: knownCrew(world) }).bundle, [sources, fileId, built, world]);
  const scene = useMemo(() => {
    if (!passage || !bundle.files[fileId]) return;
    try {
      const preview = createStoryPreview(bundle, previewInitialState(bundle, fileId), "", "");
      const beats = preview.start(fileId, passage.name).view?.scene;
      return beats && { beats, names: preview.engine.state.names };
    } catch { return; }
  }, [bundle, fileId, passage]);
  const speaker = (id: string) => scene?.names?.[id] ?? crewOf(world).find(member => member.id === id)?.name ?? id.toUpperCase();

  // a changed beat list remounts the player; the time carries over
  const fresh = scene?.beats;
  const [kept, setKept] = useState(fresh);
  const beats = kept === fresh || JSON.stringify(kept) === JSON.stringify(fresh) ? kept : fresh;
  if (beats !== kept) setKept(beats);
  const [revision, setRevision] = useState({ beats, n: 0, passage: passage?.name });
  const time = useRef(0);
  if (revision.beats !== beats) {
    if (revision.passage !== passage?.name) time.current = 0;
    setRevision({ beats, n: revision.n + 1, passage: passage?.name });
  }

  function caretLine(line: number) {
    const under = [...passages].reverse().find(p => p.line - 1 <= line);
    if (under && isScene(under.body) && under.name !== passage?.name) setPicked(under.name);
  }

  const lines = useMemo(() => passage && beats ? sceneBeatLines(passage.body, beats) : [], [passage, beats]);
  return <div role="dialog" aria-modal="true" aria-label={t("story.editor.title")}
    className="fixed inset-0 z-50 flex flex-col gap-2 bg-neutral-950 p-2 text-xs text-neutral-200">
    <div className="flex shrink-0 items-center gap-2">
      <strong className="text-sm">{t("story.editor.title")}</strong>
      <span className="text-neutral-400">{fileId}{passage && ` / ${passage.name}`}</span>
      {readOnly && <span className="text-yellow-300">{t("story.editor.readOnly")}</span>}
      <button type="button" className={button + " ml-auto"} onClick={() => {
        if (!readOnly && text !== built) save.current(text);
        onClose();
      }}>{t("story.editor.close")}</button>
    </div>
    {beats && passage ? <SceneWorkspace key={revision.n} beats={beats} name={speaker} lines={lines} bodyStart={passage.line}
      startAt={time.current} onTime={ms => { time.current = ms; }}
      left={<PassageList passages={passages} selected={passage.name} pick={setPicked}/>}
      edits={readOnly || text !== built ? undefined : line => <SceneTimelineEditFields
        source={built} passage={passage} line={line} onChange={setText}/>}
      code={(highlight, playable, playLine) => <SceneCodePane value={text} onChange={setText} readOnly={readOnly}
        highlight={highlight} playable={playable} onPlayLine={playLine} onCaretLine={caretLine}/>}/>
      : <div className="flex min-h-0 flex-1 gap-2">
        <aside className="w-64 shrink-0 overflow-auto"><PassageList passages={passages} selected={passage?.name} pick={setPicked}/></aside>
        <p className="flex-1 text-neutral-500">{t("story.editor.noScene")}</p>
        <div className="flex w-[40%] min-w-0 flex-col">
          <SceneCodePane value={text} onChange={setText} readOnly={readOnly} playable={new Set()} onPlayLine={() => {}} onCaretLine={caretLine}/>
        </div>
      </div>}
  </div>;
}

function PassageList({ passages, selected, pick }: {
  passages: readonly { name: string; body: string[] }[];
  selected?: string;
  pick: (name: string) => void;
}) {
  return <section className="flex flex-col gap-0.5">
    <strong>{t("story.editor.passages")}</strong>
    {passages.map(p => <button key={p.name} type="button" aria-pressed={p.name === selected} onClick={() => pick(p.name)}
      className={"flex items-center gap-1 rounded border px-1 py-0.5 text-left " + (p.name === selected ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-transparent hover:bg-neutral-900")}>
      <span className="min-w-0 flex-1 truncate">{p.name}</span>
      {isScene(p.body) && <span className="text-neutral-500">@scene</span>}
    </button>)}
  </section>;
}

function SceneWorkspace({ beats, name, lines, bodyStart, startAt, onTime, left, edits, code }: {
  beats: readonly SceneBeat[];
  name: (id: string) => string;
  lines: readonly (number | undefined)[];
  /** 1-based line of the passage header: body line i is source line bodyStart + i (0-based) */
  bodyStart: number;
  startAt: number;
  onTime: (ms: number) => void;
  left: React.ReactNode;
  edits?: (line?: number) => React.ReactNode;
  code: (highlight: number | undefined, playable: ReadonlySet<number>, playLine: (line: number) => void) => React.ReactNode;
}) {
  const player = useScenePlayback(beats, startAt);
  const { time, playing, durationMs, previous, next, cursor, jump } = player;
  useEffect(() => onTime(time), [time, onTime]);
  // a beat picked by stepping (several beats can share one moment); dropped as soon as the time moves elsewhere
  const [focus, setFocus] = useState<number>();
  const atTime = sceneBeatAtTime(beats, time);
  const current = focus !== undefined && player.cues.times[focus] === time ? focus : atTime;

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    const inText = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    // in the code the plain keys are the text's: there the same keys go with Alt
    if (inText ? !e.altKey : e.altKey) return;
    const clamp = (ms: number) => Math.max(0, Math.min(durationMs, ms));
    const stepBeat = (by: number) => {
      const i = Math.max(0, Math.min(beats.length - 1, (current ?? (by > 0 ? -1 : beats.length)) + by));
      jump(player.cues.times[i]);
      setFocus(i);
    };
    if (e.key === " " && !inText && !(e.target instanceof HTMLButtonElement)) player.toggle();
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const sign = e.key === "ArrowLeft" ? -1 : 1;
      if (e.ctrlKey || e.metaKey) {
        const to = sign < 0 ? previous : next;
        if (to === undefined) return;
        jump(to);
      } else jump(clamp(time + sign * (e.shiftKey ? 1000 : 100)));
    } else if (e.key === "," || e.key === ".") stepBeat(e.key === "," ? -1 : 1);
    else if (e.key === "Home") jump(0);
    else if (e.key === "End") jump(durationMs);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);
  const currentLine = current === undefined ? undefined : lines[current];
  const playable = useMemo(() => new Set(lines.flatMap(line => line === undefined ? [] : [bodyStart + line])), [lines, bodyStart]);

  function playLine(line: number) {
    const beat = sceneBeatForLine(lines, line - bodyStart);
    if (beat !== undefined) player.playFrom(player.cues.times[beat]);
  }

  const beat = current === undefined ? undefined : beats[current];
  return <>
    <div className="flex min-h-0 flex-1 gap-2">
      <aside className="flex w-64 shrink-0 flex-col gap-3 overflow-auto">
        {left}
        <section className="flex flex-col gap-1">
          <strong>{t("story.editor.beat")}</strong>
          {beat ? <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 rounded border border-neutral-800 p-2">
            <dt className="text-neutral-400">{t("story.editor.beatTime")}</dt><dd>{sceneTimeLabel(player.cues.times[current!])}</dd>
            {Object.entries(beat).map(([key, value]) => <BeatField key={key} name={key} value={value}/>)}
          </dl> : <p className="text-neutral-500">{t("story.editor.noBeat")}</p>}
          {edits?.(currentLine)}
        </section>
      </aside>
      <main className="relative flex min-w-0 flex-1 flex-col justify-end overflow-hidden rounded bg-black p-2">
        <canvas ref={player.canvas} aria-label={t("story.player.view")} className="absolute inset-0 h-full w-full object-contain"/>
        <StorySceneBackdrop beats={beats} cursor={cursor} frame={player.backdropAt(time)}/>
        {cursor.line && <StorySceneLine shown={cursor.line} name={name}/>}
      </main>
      <aside className="flex w-[38%] min-w-80 shrink-0 flex-col">
        {code(currentLine === undefined ? undefined : bodyStart + currentLine, playable, playLine)}
      </aside>
    </div>
    <section className="flex max-h-[30%] shrink-0 flex-col gap-1 overflow-auto rounded border border-neutral-800 p-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} disabled={previous === undefined} onClick={() => previous !== undefined && jump(previous)}>{t("story.player.previous")}</button>
        <button type="button" className={button} onClick={player.toggle}>{t(playing ? "story.player.pause" : "story.player.play")}</button>
        <button type="button" className={button} disabled={next === undefined} onClick={() => next !== undefined && jump(next)}>{t("story.player.next")}</button>
        <select aria-label={t("story.player.speed")} className={button} value={player.speed} onChange={event => player.setSpeed(Number(event.currentTarget.value))}>
          <option value={1}>{t("story.player.normal")}</option>
          <option value={2}>{t("story.player.double")}</option>
        </select>
        <span className="text-neutral-500">{t("story.editor.hint")}</span>
        <span className="ml-auto tabular-nums text-neutral-300">{sceneTimeLabel(time)} / {sceneTimeLabel(durationMs)}</span>
      </div>
      <StorySceneTimeline timeline={player.timeline} time={time} jump={jump} select={setFocus}/>
    </section>
  </>;
}

function BeatField({ name, value }: { name: string; value: unknown }) {
  const shown = name === "k" ? `@${String(value)}` : typeof value === "object" ? JSON.stringify(value) : String(value);
  return <>
    <dt className="text-neutral-400">{name === "k" ? t("story.editor.beatKind") : name}</dt>
    <dd className="break-words">{shown}</dd>
  </>;
}
