import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { playSceneSound } from "../audio/sceneSound";
import { speakerName, storyChoose, storyNotice, storyPortraits } from "../game/story/storyRuntime";
import { getStoryGameBridge } from "../game/story/storyGameBridge";
import type { DialogueView } from "../game/story/storyEngine";
import { clearStage, stageMoves } from "../game/story/sceneStage";
import { runScene, sceneLineAtCursor, skipScene, type SceneCursor } from "../game/story/storyScene";
import { activeWorld } from "../game/worlds";
import { t } from "../i18n";
import { useWorldLoading } from "../render/worldLoading";
import { answererOf, StorySceneBackdrop, StorySceneLine, usePortraitsAhead } from "./StoryScenePresentation";

const button = "rounded border border-neutral-500 px-3 py-1 text-neutral-100 hover:bg-neutral-800 short:py-0.5 short:text-sm";
// A story scene (`@scene`): the screen is the story's. The HUD is hidden (see [data-hud] in index.css), no key or
// pointer reaches the game, the lines come one by one and the choices after the last of them.
// `onEdit` (editors only): out of the scene and into the map editor, by Tab or the button.
export function StoryScene({ view, close, onEdit }: { view: DialogueView; close: () => void; onEdit?: () => void }) {
  const beats = view.scene!;
  // a browser plays no sound before the first tap or key
  const [started, setStarted] = useState(() => navigator.userActivation?.hasBeenActive ?? true);
  const [state, setState] = useState<{ view: DialogueView; cursor: SceneCursor }>(() => ({ view, cursor: runScene(beats, 0, false) }));
  const [selected, setSelected] = useState(0);
  // the next passage's scene starts where the screen was left (adjusted while rendering: no stale frame)
  if (state.view !== view) {
    setState({ view, cursor: runScene(beats, 0, state.cursor.black, state.cursor.ambient, state.cursor.image) });
    setSelected(0);
  }
  // (until the adjustment above re-renders, the old cursor may point past this passage's beats)
  const cursor = state.view === view ? state.cursor : runScene(beats, 0, state.cursor.black, state.cursor.ambient, state.cursor.image);
  usePortraitsAhead(useMemo(() => storyPortraits(view.file), [view.file]));
  // the picture is to go, but the world behind it is still loading: it stays up, and the scene waits with it
  const worldLoading = useWorldLoading();
  const picture = useRef<string | undefined>(undefined);
  if (cursor.image) picture.current = cursor.image;
  else if (!worldLoading) picture.current = undefined;
  const holding = worldLoading && !cursor.image && !!picture.current;
  const beat = beats[cursor.index];
  const atEnd = !beat;
  const choices = atEnd && !view.ended ? view.choices : [];
  const shown = sceneLineAtCursor(beats, cursor.index);

  const advance = () => setState((s) => ({ ...s, cursor: runScene(beats, s.cursor.index + 1, s.cursor.black, s.cursor.ambient, s.cursor.image) }));
  const next = () => {
    if (!started) setStarted(true);
    // (a click also cuts a wait short)
    else if (beat) advance();
    else if (atEnd && !choices.length) close();
  };
  const skip = () => setState((s) => ({ ...s, cursor: skipScene(beats, s.cursor.index, s.cursor.black, s.cursor.image, s.cursor.ambient) }));
  const pick = (i: number) => { if (started && i >= 0 && i < choices.length) storyChoose(i); };

  const stops = useRef<(() => void)[]>([]);
  useEffect(() => () => stops.current.forEach((stop) => stop()), []);
  useEffect(() => {
    if (started) stops.current.push(...cursor.sounds.map((id) => playSceneSound(id)));
  }, [cursor, started]);
  useEffect(() => {
    if (!started) return;
    cursor.notices?.forEach((n) => storyNotice(n.action, n.who));
    if (cursor.place) getStoryGameBridge()?.place(cursor.place);
    if (cursor.walk) getStoryGameBridge()?.walk(cursor.walk);
    // (skipped past both, only the last of one NPC counts)
    const last = new Map(cursor.approach?.map((a) => [a.target, a.away]));
    last.forEach((away, uid) => getStoryGameBridge()?.approach(uid, away));
  }, [cursor, started]);
  useEffect(() => {
    if (started) stageMoves(cursor.moves, performance.now());
  }, [cursor, started]);
  useEffect(() => clearStage, []);
  useEffect(() => {
    if (!started || !cursor.ambient) return;
    return playSceneSound(cursor.ambient, true);
  }, [cursor.ambient, started]);
  useEffect(() => {
    if (!started || holding || beat?.k !== "wait") return;
    const timer = window.setTimeout(advance, beat.ms);
    return () => window.clearTimeout(timer);
  }, [cursor, started, holding]);
  // a scene that ends with nothing left to read closes by itself
  useEffect(() => {
    if (started && atEnd && view.ended && !shown) close();
  }, [cursor, started]);

  useLayoutEffect(() => {
    document.documentElement.dataset.scene = "";
    if (document.pointerLockElement) document.exitPointerLock();
    const previous = document.activeElement;
    if (previous instanceof HTMLElement) previous.blur();
    return () => { delete document.documentElement.dataset.scene; };
  }, []);

  const edit = onEdit && (() => { close(); onEdit(); });
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    // the browser's own keys stay (reload, developer tools, shortcuts)
    if (/^F\d+$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type !== "keydown" || e.repeat) return;
    if (e.key === "Tab") { edit?.(); return; }
    if (!started) { setStarted(true); return; }
    if (choices.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") setSelected((i) => (i + (e.key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length);
      else if (e.key === "Enter") pick(selected);
      else if (/^[1-9]$/.test(e.key)) pick(Number(e.key) - 1);
    } else if (e.key === "Enter" || e.key === " ") next();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);

  const swallow = (e: { stopPropagation(): void }) => e.stopPropagation();
  return <div role="dialog" aria-modal="true" aria-label={t("story.windowTitle")} onClick={next}
    onPointerDown={swallow} onPointerUp={swallow} onPointerMove={swallow} onWheel={swallow}
    className="fixed inset-0 z-[120] flex touch-none select-none flex-col justify-end p-4 short:p-2">
    <StorySceneBackdrop beats={beats} cursor={holding ? { ...cursor, image: picture.current } : cursor} started={started}/>
    {!started
      ? <p className="relative m-auto text-lg text-neutral-300">{t("story.scene.start")}</p>
      : <>
        <div className="absolute right-4 top-4 flex gap-2 text-sm opacity-70">
          {edit && <button type="button" title="Tab" className={button} onClick={(e) => { e.stopPropagation(); edit(); }}>{t("menu.editor")}</button>}
          {cursor.index < beats.length && <button type="button" className={button} onClick={(e) => { e.stopPropagation(); skip(); }}>{t("story.scene.skip")}</button>}
        </div>
        {(shown || atEnd) && <StorySceneLine shown={shown} name={speakerName} answerer={choices.length ? answererOf(activeWorld()) : undefined}>
            <div className="mt-3 flex flex-col items-stretch gap-2 short:mt-1.5 short:gap-1">
              {choices.map((choice, i) => <button key={i} type="button" className={`text-left ${button} ${i === selected ? "bg-neutral-800" : ""}`}
                onClick={(e) => { e.stopPropagation(); pick(i); }}>
                <span className="mr-2 text-neutral-400">{i + 1}.</span>{choice.label}
              </button>)}
              {!choices.length && <button type="button" className={`self-end ${button}`} onClick={(e) => { e.stopPropagation(); next(); }}>
                {t("story.scene.next")}
              </button>}
            </div>
        </StorySceneLine>}
      </>}
  </div>;
}
