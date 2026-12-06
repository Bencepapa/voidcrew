import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { playSceneSound } from "../audio/sceneSound";
import { speakerName, storyChoose, storyNotice } from "../game/story/storyRuntime";
import { getStoryGameBridge } from "../game/story/storyGameBridge";
import type { DialogueView } from "../game/story/storyEngine";
import { clearStage, stageMoves } from "../game/story/sceneStage";
import { resolveSceneImage, runScene, skipScene, type SceneCursor } from "../game/story/storyScene";
import { t } from "../i18n";
import { sharedImage, useSharedImages } from "../render/sharedImages";

const button = "rounded border border-neutral-500 px-3 py-1 text-neutral-100 hover:bg-neutral-800";
const sceneImageUrl = (id: string) => resolveSceneImage(id, sharedImage, import.meta.env.BASE_URL);

// drawn only once its picture has loaded: a speaker without one never gets an empty frame, and the last speaker's
// picture does not stay on while the next one's loads
function Portrait({ id }: { id: string }) {
  const [loaded, setLoaded] = useState<string>();
  const url = useSharedImages().find((image) => image.id === id && image.type === "portrait")?.url
    ?? `${import.meta.env.BASE_URL}portraits/${id}.webp`;
  useEffect(() => {
    const picture = new Image();
    picture.onload = () => setLoaded(url);
    picture.src = url;
    return () => { picture.onload = null; };
  }, [url]);
  if (loaded !== url) return null;
  return <img src={url} alt="" className="h-24 w-24 shrink-0 rounded border border-neutral-700 object-cover sm:h-32 sm:w-32"/>;
}

// A story scene (`@scene`): the screen is the story's. The HUD is hidden (see [data-hud] in index.css), no key or
// pointer reaches the game, the lines come one by one and the choices after the last of them.
export function StoryScene({ view, close }: { view: DialogueView; close: () => void }) {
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
  const { cursor } = state;
  // still pictures: the one that should show, with the one it replaces kept under it while it fades in (or out)
  const sharedImages = useSharedImages();
  const imageUrl = cursor.image && sceneImageUrl(cursor.image);
  const [images, setImages] = useState<{ now?: string; under?: string }>({});
  if (images.now !== imageUrl) setImages({ now: imageUrl, under: images.now });
  useEffect(() => {
    // (every picture of the passage is fetched before its turn comes)
    const urls = new Set(beats.flatMap(b => b.k === "image" && b.src ? [sceneImageUrl(b.src)] : []));
    for (const url of urls) new Image().src = url;
  }, [beats, sharedImages]);
  const picture = "pointer-events-none absolute inset-0 h-full w-full object-cover";
  const beat = beats[cursor.index];
  const atEnd = !beat;
  const choices = atEnd && !view.ended ? view.choices : [];
  // a line waiting for the player; else the last one passed stays (through a timed passage's waits, under the choices)
  // (an `@clear` after it takes it away)
  const line = beat?.k === "line" ? beat : beats.slice(0, cursor.index).reverse().find((b) => b.k === "clear" || (b.k === "line" && (b.auto || atEnd)));
  const shown = line?.k === "line" ? line : undefined;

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
    if (cursor.walk) getStoryGameBridge()?.walk(cursor.walk);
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
    if (!started || beat?.k !== "wait") return;
    const timer = window.setTimeout(advance, beat.ms);
    return () => window.clearTimeout(timer);
  }, [cursor, started]);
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

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    // the browser's own keys stay (reload, developer tools, shortcuts)
    if (/^F\d+$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type !== "keydown" || e.repeat) return;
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
    className="fixed inset-0 z-[120] flex touch-none select-none flex-col justify-end p-4">
    {images.under && <img src={images.under} alt="" className={picture}
      style={images.now ? undefined : { animation: `scene-image-out ${cursor.imageMs}ms linear forwards` }}/>}
    {images.now && <img key={images.now} src={images.now} alt="" className={picture} style={{ animation: `scene-image-in ${cursor.imageMs}ms linear` }}/>}
    <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: cursor.black || !started ? 1 : 0, transition: `opacity ${cursor.fadeMs}ms linear` }}/>
    {!started
      ? <p className="relative m-auto text-lg text-neutral-300">{t("story.scene.start")}</p>
      : <>
        {cursor.index < beats.length && <button type="button" className={`absolute right-4 top-4 text-sm opacity-70 ${button}`}
          onClick={(e) => { e.stopPropagation(); skip(); }}>{t("story.scene.skip")}</button>}
        {(shown || atEnd) && <section className="relative mx-auto flex max-h-full w-full max-w-3xl gap-4 overflow-auto rounded border border-neutral-700 bg-neutral-950/90 p-4">
          {shown?.speaker && <Portrait id={shown.speaker}/>}
          <div className="min-w-0 flex-1">
            {shown?.speaker && <p className="mb-1 text-xs uppercase tracking-wide text-amber-300">{speakerName(shown.speaker)}</p>}
            {shown && <p className={`whitespace-pre-wrap break-words text-lg text-neutral-100 ${shown.speaker ? "" : "italic"}`}>{shown.text}</p>}
            <div className="mt-3 flex flex-col items-stretch gap-2">
              {choices.map((choice, i) => <button key={i} type="button" className={`text-left ${button} ${i === selected ? "bg-neutral-800" : ""}`}
                onClick={(e) => { e.stopPropagation(); pick(i); }}>
                <span className="mr-2 text-neutral-400">{i + 1}.</span>{choice.label}
              </button>)}
              {!choices.length && <button type="button" className={`self-end ${button}`} onClick={(e) => { e.stopPropagation(); next(); }}>
                {t(atEnd ? "dialogue.popup.close" : "story.scene.next")}
              </button>}
            </div>
          </div>
        </section>}
      </>}
  </div>;
}
