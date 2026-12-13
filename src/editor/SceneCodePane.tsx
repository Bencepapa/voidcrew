import { defaultKeymap, history, historyKeymap, isolateHistory, redo, redoDepth, undo, undoDepth } from "@codemirror/commands";
import { lintGutter, setDiagnostics } from "@codemirror/lint";
import { Annotation, Compartment, EditorState, RangeSet, StateEffect, StateField, Text, Transaction, type Range } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, gutter, keymap, lineNumbers } from "@codemirror/view";
import { useLayoutEffect, useRef, useState } from "react";
import type { StoryProblem } from "../game/story/storyParse";
import { readTweeSource } from "../game/story/storyTweeSource";
import { tweeChange } from "../game/story/tweeAuthoring";
import { t } from "../i18n";
import { storyProblemMessage } from "./StoryProblems";
import { tweeCodeMirror, type TweeOptions } from "./tweeCodeMirror";

interface SceneCodePaneProps {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  highlight?: number;
  playable: ReadonlySet<number>;
  problems?: readonly StoryProblem[];
  options?: TweeOptions;
  onPlayLine: (line: number) => void;
  onCaretLine?: (line: number) => void;
}

const external = Annotation.define<boolean>();
const playingLine = StateEffect.define<number | undefined>();
const playingLineField = StateField.define({
  create: () => Decoration.none,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(playingLine)) {
      return effect.value === undefined ? Decoration.none : Decoration.set([
        Decoration.line({ class: "cm-scene-playing" }).range(effect.value),
      ]);
    }
    return value.map(transaction.changes);
  },
  provide: field => EditorView.decorations.from(field),
});

class PlayMarker extends GutterMarker {
  constructor(readonly line: number, readonly play: (line: number) => void) { super(); }
  eq(other: PlayMarker) { return this.line === other.line; }
  toDOM() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cm-scene-play";
    button.textContent = "▶";
    button.title = t("story.editor.playToLine");
    button.setAttribute("aria-label", t("story.editor.playLineNumber", { line: this.line + 1 }));
    button.addEventListener("click", () => this.play(this.line));
    return button;
  }
}
const playLines = StateEffect.define<readonly Range<GutterMarker>[]>();
const playLinesField = StateField.define({
  create: () => gutterSet([]),
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(playLines)) return gutterSet(effect.value);
    return value.map(transaction.changes);
  },
});
function gutterSet(ranges: readonly Range<GutterMarker>[]) { return RangeSet.of(ranges, true); }

export function SceneCodePane(props: SceneCodePaneProps) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView>(null);
  const latest = useRef(props);
  latest.current = props;
  const [editability] = useState(() => new Compartment());
  const [depth, setDepth] = useState({ undo: 0, redo: 0 });
  const editable = (readOnly?: boolean) => [EditorState.readOnly.of(!!readOnly), EditorView.editable.of(!readOnly)];
  useLayoutEffect(() => {
    const current = latest.current;
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({ doc: current.value, extensions: [
        EditorState.lineSeparator.of(current.value.match(/\r\n|\r|\n/)?.[0] ?? "\n"),
        editability.of(editable(current.readOnly)),
        EditorView.contentAttributes.of({ "aria-label": t("story.editor.code"), spellcheck: "false" }),
        EditorState.phrases.of({ Completions: t("story.editor.completions"), Diagnostics: t("story.editor.diagnostics"),
          "No diagnostics": t("story.editor.noDiagnostics"), close: t("story.editor.close") }),
        lineNumbers(), lintGutter(), history(), playingLineField, playLinesField,
        gutter({ markers: state => state.state.field(playLinesField), initialSpacer: () => new PlayMarker(0, () => {}) }),
        tweeCodeMirror(() => latest.current.options ?? {}),
        keymap.of([{ key: "Mod-Enter", run: view => {
          latest.current.onPlayLine(view.state.doc.lineAt(view.state.selection.main.head).number - 1);
          return true;
        } }, ...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            setDepth({ undo: undoDepth(update.state), redo: redoDepth(update.state) });
            if (!update.transactions.some(transaction => transaction.annotation(external))) latest.current.onChange(update.state.sliceDoc());
          }
          if (update.selectionSet) latest.current.onCaretLine?.(update.state.doc.lineAt(update.state.selection.main.head).number - 1);
        }),
      ] }),
    });
    editor.current = view;
    return () => { view.destroy(); editor.current = null; };
  }, [editability]);

  useLayoutEffect(() => {
    editor.current?.dispatch({ effects: editability.reconfigure(editable(props.readOnly)) });
  }, [editability, props.readOnly]);

  useLayoutEffect(() => {
    const view = editor.current!;
    const before = view.state.doc.toString();
    const after = props.value.replace(/\r\n?|\n/g, "\n");
    if (before === after) return;
    const { insert, ...range } = tweeChange(before, after);
    view.dispatch({ changes: { ...range, insert: Text.of(insert.split("\n")) },
      annotations: [external.of(true), Transaction.addToHistory.of(!props.readOnly), isolateHistory.of("full")] });
  }, [props.value, props.readOnly]);

  useLayoutEffect(() => {
    const view = editor.current!;
    const { doc } = view.state;
    const range = props.highlight !== undefined && props.highlight < doc.lines ? doc.line(props.highlight + 1) : undefined;
    const outside = range && !view.visibleRanges.some(({ from, to }) => range.from >= from && range.from <= to);
    view.dispatch({ effects: [playingLine.of(range?.from), ...(outside ? [EditorView.scrollIntoView(range.from, { y: "center" })] : [])] });
  }, [props.highlight, props.value]);

  useLayoutEffect(() => {
    const view = editor.current!;
    const { doc } = view.state;
    const markers = [...props.playable].filter(line => line < doc.lines)
      .map(line => new PlayMarker(line, selected => latest.current.onPlayLine(selected)).range(doc.line(line + 1).from));
    view.dispatch({ effects: playLines.of(markers) });
  }, [props.playable, props.value]);

  useLayoutEffect(() => {
    const view = editor.current!;
    const { doc } = view.state;
    const passages = readTweeSource(props.value).passages;
    const diagnostics = (props.problems ?? []).flatMap(problem => {
      const row = problem.line ?? passages.find(passage => passage.name === problem.passage)?.line;
      if (!row || row < 1 || row > doc.lines) return [];
      const line = doc.line(row);
      return [{ from: line.from, to: line.to, severity: problem.severity, message: storyProblemMessage(problem) }];
    });
    view.dispatch(setDiagnostics(view.state, diagnostics));
  }, [props.problems, props.value]);

  return <div className="flex min-h-0 flex-1 flex-col gap-1">
    {!props.readOnly && <div className="flex gap-2">
      <button type="button" className="disabled:opacity-40" disabled={!depth.undo} onClick={() => editor.current && undo(editor.current)}>{t("story.editor.undo")}</button>
      <button type="button" className="disabled:opacity-40" disabled={!depth.redo} onClick={() => editor.current && redo(editor.current)}>{t("story.editor.redo")}</button>
    </div>}
    <div ref={host} className="min-h-0 flex-1 overflow-hidden rounded border border-neutral-700"/>
  </div>;
}
