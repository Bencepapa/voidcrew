// The scene editor's source pane: a plain textarea with line numbers, the playing line highlighted and a
// "play to here" button on the lines that start a beat. Kept small so a code editor can replace it later.
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";

const LINE = 18;

export interface SceneCodePaneProps {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  /** 0-based line of the beat playing now */
  highlight?: number;
  /** 0-based lines that get a "play to here" button */
  playable: ReadonlySet<number>;
  onPlayLine: (line: number) => void;
  onCaretLine?: (line: number) => void;
}

const lineAt = (text: string, offset: number) => text.slice(0, offset).split(/\r\n|\r|\n/).length - 1;

export function SceneCodePane({ value, onChange, readOnly, highlight, playable, onPlayLine, onCaretLine }: SceneCodePaneProps) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  const count = value.split(/\r\n|\r|\n/).length;

  useEffect(() => {
    const element = area.current;
    if (!element || highlight === undefined) return;
    const top = highlight * LINE;
    if (top < element.scrollTop || top + LINE > element.scrollTop + element.clientHeight) {
      element.scrollTop = Math.max(0, top - element.clientHeight / 3);
    }
  }, [highlight]);

  const caret = () => {
    const element = area.current;
    if (element) onCaretLine?.(lineAt(element.value, element.selectionStart));
  };
  const label = t("story.editor.playToLine");
  return <div className="relative flex min-h-0 flex-1 overflow-hidden rounded border border-neutral-800 bg-neutral-950 font-mono text-xs">
    <div className="relative w-14 shrink-0 overflow-hidden border-r border-neutral-800 text-right text-neutral-500">
      <div style={{ transform: `translateY(${-scroll.top}px)`, paddingTop: 4 }}>
        {Array.from({ length: count }, (_, line) => <div key={line} className={"flex items-center justify-end gap-1 pr-1 " + (line === highlight ? "bg-amber-400/20 text-amber-200" : "")} style={{ height: LINE }}>
          {playable.has(line) && <button type="button" title={label} aria-label={`${label}: ${line + 1}`}
            className="leading-none text-emerald-400 hover:text-emerald-200" onClick={() => onPlayLine(line)}>▶</button>}
          <span>{line + 1}</span>
        </div>)}
      </div>
    </div>
    <div className="relative min-w-0 flex-1">
      {highlight !== undefined && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bg-amber-400/15"
        style={{ top: 4 + highlight * LINE - scroll.top, height: LINE }}/>}
      <textarea ref={area} value={value} readOnly={readOnly} spellCheck={false} wrap="off" aria-label={t("story.editor.code")}
        className="absolute inset-0 resize-none whitespace-pre bg-transparent px-2 text-neutral-100 outline-none"
        style={{ lineHeight: `${LINE}px`, paddingTop: 4, paddingBottom: 4 }}
        onScroll={event => setScroll({ top: event.currentTarget.scrollTop, left: event.currentTarget.scrollLeft })}
        onChange={event => onChange(event.target.value)}
        onSelect={caret} onClick={caret}
        onKeyDown={event => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            onPlayLine(lineAt(event.currentTarget.value, event.currentTarget.selectionStart));
          }
        }}/>
    </div>
  </div>;
}
