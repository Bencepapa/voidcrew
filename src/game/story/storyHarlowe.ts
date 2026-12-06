import { parseLink } from "../dialogue";
import { collectRefs, parseExpr, type Expr, type Value } from "./expr";
import { diagnostic } from "./storyDiagnostics";
import { assignmentDefault, harloweArguments, harloweExpression, harloweString, reportArgumentMacros, supportedName } from "./storyHarloweExpression";
import type { ExprRef, SetCommand, StoryNode, StoryProblem } from "./storyParse";
import { debugPassage, harloweMacro, harloweVariable, lifecycleTag, type TweePassage } from "./storyTweeSource";

type Branch = { cond: ExprRef; then: LocatedStoryLine[]; else: LocatedStoryLine[] };
type Timed = { ms: number; body: LocatedStoryLine[] };
export type LocatedStoryLine = { line: number } & ({ raw: string } | { node: StoryNode } | { branch: Branch } | { after: Timed });
type ConvertedPassage = Omit<TweePassage, "body"> & { body: LocatedStoryLine[] };

export interface HarloweTimerRange {
  start: number;
  bodyStart: number;
  end: number;
  depth: number;
  ms: number;
}

const commandLine = /^[\t ]*@[^\n]*/;
const assignment = /^\$([A-Za-z_][\w]*)\s+to\b\s*/i;
const unsupportedMarkup = /^(?:\[|\{|\}|<!--|<\/?[a-z][\w-]*(?=[\s/>])|&(?:#\w+|[a-z]+);|<<|''|\/\/|\*\*|~~|\^\^|\x60|__(?!\w)|\|[\w-]+[>\)]|\?(?!\d)[\p{L}_][\p{L}\p{N}_]*|\\(?=\n|$))/iu;
const blockMarkup = /^[\t ]*(?:#{1,6}[\t ]|\*+[\t ]|(?:0\.)+[\t ]|-{3,}(?=\s|$)|={2,}>|<={2,}|[=]+><[=]+|[=]+\|)/;
const proseSyntax = (text: string) => unsupportedMarkup.exec(text)?.[0]
  ?? harloweMacro.exec(text)?.[1]
  ?? harloweVariable.exec(text)?.[0]
  ?? (/^_[\p{L}][\p{L}\p{N}_]*/u.exec(text)?.[0]);

/** Lower Harlowe to the story dialect's nodes, retaining raw @ lines and original source locations. */
export function convertHarlowe(id: string, passages: readonly TweePassage[], preamble: readonly string[] = [],
  onTimer?: (passage: TweePassage, range: HarloweTimerRange) => void) {
  const problems: StoryProblem[] = [];
  const assignments = new Map<string, Expr>();
  const variables = new Set<string>();
  const bindings = new Map<string, { item: string; passage: string; line: number }>();
  const converted: ConvertedPassage[] = [];
  const metadataNames = new Set(["StoryData", "StoryTitle", "FileData"]);
  const declarations = new Set<string>();
  const start = preamble.findIndex(line => line.trim());
  if (start >= 0) problem(undefined, start + 1, "::");

  function problem(passage: string | undefined, line: number, construct: string, invalid = false) {
    const issue = invalid
      ? diagnostic("harloweInvalid")`Malformed or unsupported arguments or placement for Harlowe construct "${construct}"`
      : diagnostic("harloweUnsupported")`Unsupported Harlowe construct "${construct}"`;
    problems.push({ severity: "error", file: id, passage, line, ...issue });
  }
  function bind(raw: string, passage: string, line: number, depth: number) {
    const match = /^\s*@bind\s+\$([A-Za-z_][\w]*)\s*=\s*(.+)$/i.exec(raw);
    const parsed = match && parseExpr(match[2]);
    if (depth || !match || !parsed || !parsed.ok || parsed.expr.t !== "call" || parsed.expr.fn !== "has"
      || parsed.expr.args[0]?.t !== "lit" || typeof parsed.expr.args[0].v !== "string" || !parsed.expr.args[0].v) {
      problem(passage, line, "@bind", true);
    } else if (bindings.has(match[1])) problem(passage, line, "@bind", true);
    else bindings.set(match[1], { item: parsed.expr.args[0].v, passage, line });
  }

  for (const passage of passages) {
    if (debugPassage(passage)) continue;
    for (const tag of passage.tags) if (lifecycleTag.test(tag)) problem(passage.name, passage.line, tag);
    const body = metadataNames.has(passage.name)
      ? passage.body.flatMap((raw, index) => {
        const line = passage.line + index + 1;
        if (passage.name === "FileData") {
          if (/^\s*@bind\b/i.test(raw)) { bind(raw, passage.name, line, 0); return [{ raw: "", line }]; }
          const declaration = /^\s*@var\s+([A-Za-z_][\w-]*)(?=\s|=|$)/i.exec(raw);
          if (declaration) declarations.add(declaration[1]);
          if (raw.trim() && !raw.trimStart().startsWith("@")) problem(passage.name, line, harloweMacro.exec(raw.trim())?.[1] ?? "FileData");
        }
        return [{ raw, line }];
      })
      : convertBody(passage);
    converted.push({ ...passage, body });
  }

  for (const [name, binding] of bindings) if (declarations.has(name)) problem(binding.passage, binding.line, "@bind", true);
  const defaults = new Map<string, Value>();
  function defaultFor(name: string, chain: ReadonlySet<string> = new Set()): Value {
    if (bindings.has(name)) return false;
    if (defaults.has(name)) return defaults.get(name)!;
    const expr = assignments.get(name);
    if (!expr || chain.has(name) || chain.size >= 80) return 0;
    const next = new Set(chain).add(name);
    const value = assignmentDefault(expr, ref => defaultFor(ref, next));
    defaults.set(name, value);
    return value;
  }
  const vars = Object.fromEntries([...variables].filter(name => !declarations.has(name) && !bindings.has(name))
    .map(name => [name, defaultFor(name)]));
  return { passages: converted, vars, bindings: new Map([...bindings].map(([name, { item }]) => [name, item])), problems };

  function convertBody(passage: TweePassage): LocatedStoryLine[] {
    const source = passage.body.join("\n");
    const starts = [0];
    for (const match of source.matchAll(/\n/g)) starts.push(match.index + 1);
    let pos = 0;
    function line(offset: number) {
      let low = 0;
      let high = starts.length;
      while (high - low > 1) {
        const mid = (low + high) >>> 1;
        if (starts[mid] <= offset) low = mid;
        else high = mid;
      }
      return passage.line + low + 1;
    }
    const report = (offset: number, name: string, invalid = false) => problem(passage.name, line(offset), name, invalid);
    function expression(text: string, offset: number, name: string, self?: string): (ExprRef & { expr: Expr }) | undefined {
      const expr = harloweExpression(text, self);
      if (!expr) {
        report(offset, name, true);
        return undefined;
      }
      for (const ref of collectRefs(expr).vars) variables.add(ref.name);
      return { src: text, expr };
    }
    function labelMarkup(label: string): string | undefined {
      for (let i = 0; i < label.length; i++) {
        const issue = proseSyntax(label.slice(i));
        if (issue && (label[i] !== "_" || i === 0 || !/\w/.test(label[i - 1]))) return issue;
      }
      return undefined;
    }
    function body(depth: number): LocatedStoryLine[] {
      const out: LocatedStoryLine[] = [];
      let from = pos;
      const add = (node: StoryNode, offset: number) => out.push({ node, line: line(offset) });
      function flush() {
        if (pos > from) add({ k: "text", text: source.slice(from, pos), inline: true }, from);
      }
      while (pos < source.length) {
        const at = pos;
        const rest = source.slice(pos);
        const lineStart = pos === 0 || source[pos - 1] === "\n";
        const raw = lineStart ? commandLine.exec(rest)?.[0] : undefined;
        const macro = harloweMacro.exec(rest);
        if (raw) {
          flush();
          if (/^\s*@bind\b/i.test(raw)) bind(raw, passage.name, line(pos), depth);
          else out.push({ raw, line: line(pos) });
          pos += raw.length + Number(source[pos + raw.length] === "\n");
        } else if (rest.startsWith("[[")) {
          flush();
          const link = /^\[\[([^\[\]\n]+)\]\]/.exec(rest);
          if (!link) { report(at, "[[link]]", true); pos += 2; }
          else {
            const { label, to } = parseLink(link[1]);
            const issue = labelMarkup(label);
            if (!label || !to || (link[1].includes("|") && !/->|<-/.test(link[1]))) report(at, "[[link]]", true);
            else if (issue) report(at, issue);
            else add({ k: "choice", label, to }, at);
            pos += link[0].length;
            if (/^[\t ]+@if\b/i.test(source.slice(pos))) report(pos, "inline @if");
          }
        } else if (rest[0] === "]" && depth) {
          flush();
          return out;
        } else if (macro) {
          flush();
          const name = macro[1].toLowerCase();
          const parsed = harloweArguments(source, pos + macro[0].length);
          if (!parsed) { report(at, name, true); pos += macro[0].length; }
          else {
            pos = parsed.end;
            const { args } = parsed;
            for (const arg of args) reportArgumentMacros(arg, report);
            if (name === "if") {
              const cond = args.length === 1 ? expression(args[0].text, args[0].offset, name) : undefined;
              if (args.length !== 1) report(at, name, true);
              const branch = hooks(name, at, cond, depth);
              if (branch) out.push({ branch, line: line(at) });
            } else if (name === "after") {
              // (a second argument, how fast a held key skips, has no meaning in the game)
              const time = /^(\d+(?:\.\d+)?)(ms|s)$/.exec(args[0]?.text ?? "");
              if (!time || args.length > 2) report(at, name, true);
              const ms = time && Math.round(Number(time[1]) * (time[2] === "s" ? 1000 : 1));
              const nodes = hook(name, at, depth, onTimer && ms !== null
                ? (bodyStart, end) => onTimer(passage, { start: at, bodyStart, end, depth, ms }) : undefined);
              if (ms !== null) out.push({ after: { ms, body: nodes }, line: line(at) });
            } else if (name === "$sfx" || name === "$ambient") {
              // the story's sound macros: Twine runs the author's own definitions (a `twine-only` passage)
              const id = args.length === 1 ? harloweString(args[0].text) : undefined;
              if (!id || !/^[\w-]+$/.test(id)) report(at, name, true);
              else add({ k: "cmd", cmd: { kind: name === "$sfx" ? "sfx" : "ambient", id } }, at);
            } else if (name === "set") {
              if (!args.length) report(at, name, true);
              const edits: { cmd: SetCommand; line: number }[] = [];
              for (const arg of args) {
                const match = assignment.exec(arg.text);
                if (!match) { report(arg.offset, name, true); continue; }
                const target = match[1];
                const value = expression(arg.text.slice(match[0].length), arg.offset + match[0].length, name, target);
                if (!value) continue;
                variables.add(target);
                if (!assignments.has(target)) assignments.set(target, value.expr);
                edits.push({ cmd: { kind: "set", target: { name: target }, op: "=", value }, line: line(arg.offset) });
              }
              if (edits.length) add({ k: "setBatch", edits }, at);
            } else if (name === "print") {
              if (args.length !== 1) report(at, name, true);
              else {
                const value = expression(args[0].text, args[0].offset, name);
                if (value) add({ k: "print", value }, at);
              }
            } else if (name === "link-goto" || name === "go-to") {
              const values = args.map(arg => harloweString(arg.text));
              const [label, to = label] = values;
              if (!label || !to || values.some(value => value === undefined) || values.length > (name === "go-to" ? 1 : 2)) {
                report(at, name, true);
              } else if (name === "go-to") add({ k: "cmd", cmd: { kind: "goto", target: to, replaceText: true } }, at);
              else {
                const issue = labelMarkup(label);
                if (issue) report(at, issue);
                else add({ k: "choice", label, to }, at);
              }
            } else report(at, name, name === "else" || name === "else-if");
          }
        } else {
          const variable = harloweVariable.exec(rest)?.[0];
          const issue = variable ?? (lineStart ? blockMarkup.exec(rest)?.[0]?.trim() : undefined)
            ?? (rest[0] === "_" && /\w/.test(source[pos - 1] ?? "") ? undefined : proseSyntax(rest));
          if (!issue && rest[0] !== "]") { pos++; continue; }
          flush();
          if (variable && supportedName.test(variable.slice(1))) {
            const name = variable.slice(1);
            variables.add(name);
            add({ k: "print", value: { src: variable, expr: { t: "var", ref: { name } } } }, at);
          } else report(at, issue ?? "]");
          pos += issue?.length ?? 1;
        }
        from = pos;
      }
      flush();
      return out;
    }
    function hook(name: string, at: number, depth: number, onRange?: (bodyStart: number, end: number) => void): LocatedStoryLine[] {
      const bracket = /^\s*\[/.exec(source.slice(pos));
      if (!bracket || depth >= 80) { report(at, name, true); return []; }
      pos += bracket[0].length;
      const bodyStart = pos;
      const nodes = body(depth + 1);
      if (source[pos] !== "]") report(at, name, true);
      else { pos++; onRange?.(bodyStart, pos); }
      return nodes;
    }
    function hooks(name: string, at: number, cond: ExprRef | undefined, depth: number): Branch | undefined {
      const then = hook(name, at, depth);
      const root = cond ? { cond, then, else: [] } satisfies Branch : undefined;
      let branch: Branch | undefined = root;
      for (let count = 0;; count++) {
        const space = /^\s*/.exec(source.slice(pos))![0].length;
        const nextAt = pos + space;
        const next = harloweMacro.exec(source.slice(nextAt));
        const kind = next?.[1].toLowerCase();
        if (!next || (kind !== "else-if" && kind !== "else")) break;
        if (depth + count >= 80) break;
        const parsed = harloweArguments(source, nextAt + next[0].length);
        if (!parsed) break;
        for (const arg of parsed.args) reportArgumentMacros(arg, report);
        pos = parsed.end;
        if (kind === "else") {
          if (parsed.args.length) report(nextAt, kind, true);
          const nodes = hook(kind, nextAt, depth + count);
          if (branch) branch.else = nodes;
          break;
        }
        const arg = parsed.args.length === 1 ? parsed.args[0] : undefined;
        if (!arg) report(nextAt, kind, true);
        const guard = arg && expression(arg.text, arg.offset, kind);
        const nodes = hook(kind, nextAt, depth + count + 1);
        if (branch && guard) {
          const nested: Branch = { cond: guard, then: nodes, else: [] };
          branch.else.push({ branch: nested, line: line(nextAt) });
          branch = nested;
        }
      }
      return root;
    }
    return body(0);
  }
}
