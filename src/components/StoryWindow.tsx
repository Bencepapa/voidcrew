import { useEffect, useRef, useState } from "react";
import { storyChoose, storyCurrentWindow, storyEndDialogue, useStoryRevision } from "../game/story/storyRuntime";
import { t } from "../i18n";

// An `[on]` passage with `@window`: a dialogue over the game with the passage's text and choices.
// It is not an NPC talk (the engine queues one until no combat, shop, dialogue or cutscene is on),
// so it has no portrait; Esc or the last button closes it.
export function StoryWindow({ partyDock }: { partyDock: HTMLElement | null }) {
  useStoryRevision();
  const view = storyCurrentWindow();
  const [selected, setSelected] = useState(0);
  const [bottomInset, setBottomInset] = useState(0);
  const root = useRef<HTMLElement>(null);
  const choices = view && !view.ended ? view.choices : [];

  useEffect(() => {
    if (!partyDock) { setBottomInset(0); return; }
    const update = () => setBottomInset(Math.max(0, window.innerHeight - partyDock.getBoundingClientRect().top));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(partyDock);
    if (partyDock.parentElement) observer.observe(partyDock.parentElement);
    window.addEventListener("resize", update);
    return () => { observer.disconnect(); window.removeEventListener("resize", update); };
  }, [partyDock]);

  useEffect(() => { root.current?.focus(); }, []);
  useEffect(() => { setSelected(0); }, [view?.file, view?.passage]);

  const latest = useRef({ choices, selected, close: storyEndDialogue });
  latest.current = { choices, selected, close: storyEndDialogue };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const { choices, selected, close } = latest.current;
      const swallow = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      if (e.key === "Escape") { swallow(); if (!e.repeat) close(); }
      else if (e.key === "Enter") {
        swallow();
        if (e.repeat) return;
        if (choices.length) storyChoose(selected); else close();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        swallow();
        if (choices.length) setSelected(i => (i + (e.key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length);
      } else if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
        swallow();
        if (!e.repeat && Number(e.key) <= choices.length) storyChoose(Number(e.key) - 1);
      } else if (e.key === "Tab") swallow();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);

  if (!view) return null;
  return <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-4"
    style={bottomInset > 0 ? { paddingBottom: `calc(1rem + ${bottomInset}px)` } : undefined}
    onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}>
    <section ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("story.windowTitle")}
      className="pointer-events-auto flex max-h-full w-full max-w-2xl flex-col gap-2 overflow-auto rounded border border-neutral-500 bg-neutral-950 p-4 shadow-xl outline-none">
      <p className="text-xs uppercase tracking-wide text-neutral-400">{t("story.windowTitle")}</p>
      {view.text && <p className="whitespace-pre-wrap break-words text-neutral-100">{view.text}</p>}
      <div className="mt-1 flex flex-col items-stretch gap-1">
        {choices.map((choice, i) => <button key={i} type="button"
          className={`rounded border px-3 py-1 text-left text-neutral-100 ${i === selected ? "border-neutral-300 bg-neutral-800" : "border-neutral-600 hover:bg-neutral-800"}`}
          onMouseEnter={() => setSelected(i)} onClick={() => storyChoose(i)}>
          <span className="mr-2 text-neutral-400">{i + 1}.</span>{choice.label}
        </button>)}
        {!choices.length && <button type="button" autoFocus
          className="self-start rounded border border-neutral-500 px-3 py-1 text-neutral-100 hover:bg-neutral-800" onClick={storyEndDialogue}>
          {t("dialogue.popup.close")}
        </button>}
      </div>
    </section>
  </div>;
}
