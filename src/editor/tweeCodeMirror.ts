import { autocompletion } from "@codemirror/autocomplete";
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { EditorView, hoverTooltip } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { sceneSyntax, tweeCompletion } from "../game/story/tweeAuthoring";

type CompletionKind = NonNullable<ReturnType<typeof tweeCompletion>>["kind"];
export type TweeOptions = Partial<Record<Exclude<CompletionKind, "command">, readonly string[]>>;

const twee = StreamLanguage.define({
  token(stream) {
    if (stream.sol() && stream.match(/^\s*::.*$/)) return "heading";
    if (stream.match(/\/\/.*$/)) return "comment";
    if (stream.match(/\[\[[^\]]*(?:\]\]|$)/)) return "link";
    if (stream.match(/\(\s*\$?[\w-]+\s*:/)) return "macroName";
    if ((stream.sol() || /[\s\[]/.test(stream.string[stream.pos - 1])) && stream.match(/^@[\w-]+/)) return "keyword";
    stream.next();
    return null;
  },
});

export function tweeCodeMirror(options: () => TweeOptions) {
  return [
    twee,
    syntaxHighlighting(HighlightStyle.define([
      { tag: tags.heading, color: "#161616", backgroundColor: "#e5e5e5", fontWeight: "bold" },
      { tag: tags.link, color: "#382800", backgroundColor: "#fde68a" },
      { tag: tags.macroName, color: "#6b21a8", fontWeight: "bold" },
      { tag: tags.keyword, color: "#075985", fontWeight: "bold" },
      { tag: tags.comment, color: "#626262", fontStyle: "italic" },
    ])),
    autocompletion({ override: [context => {
      const line = context.state.doc.lineAt(context.pos);
      const hint = tweeCompletion(line.text.slice(0, context.pos - line.from));
      if (!hint) return null;
      const values = hint.kind === "command" ? Object.keys(sceneSyntax).filter(name => name.startsWith("@")) : options()[hint.kind] ?? [];
      return { from: context.pos - hint.length, options: [...new Set(values)].map(label => ({
        label, type: hint.kind === "command" ? "keyword" : "text",
        ...(hint.kind === "command" && { info: sceneSyntax[label] }),
      })) };
    }] }),
    hoverTooltip((view, position) => {
      const line = view.state.doc.lineAt(position);
      for (const match of line.text.matchAll(/@[\w-]+|(?<=\()\s*\$?[\w-]+(?=\s*:)/g)) {
        const from = line.from + match.index;
        const to = from + match[0].length;
        const signature = sceneSyntax[match[0].trim().toLowerCase()];
        if (signature && position >= from && position <= to) return { pos: from, end: to, above: true, create() {
          const dom = document.createElement("code");
          dom.textContent = signature;
          dom.style.padding = "4px 8px";
          return { dom };
        } };
      }
      return null;
    }),
    EditorView.theme({
      "&": { height: "100%", backgroundColor: "#fafafa", color: "#171717" },
      ".cm-scroller": { overflow: "auto" },
      ".cm-content, .cm-gutter": { fontSize: "12px", lineHeight: "19px" },
      ".cm-gutters": { backgroundColor: "#efefef", color: "#525252" },
      ".cm-scene-playing": { backgroundColor: "#fef3c7" },
      ".cm-scene-play": { width: "20px", color: "#166534", cursor: "pointer", textAlign: "center" },
    }),
  ];
}
