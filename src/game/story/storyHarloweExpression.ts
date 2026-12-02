import { parseExpr, type Expr, type Value } from "./expr";
import { harloweMacro, harloweVariable } from "./storyTweeSource";

type Report = (offset: number, construct: string) => void;
export interface HarloweArgument { text: string; offset: number }

const quoted = /^(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')/;
export const supportedName = /^[A-Za-z_][\w]*$/;

export function harloweString(source: string): string | undefined {
  const raw = quoted.exec(source)?.[0];
  if (!raw || raw.length !== source.length) return undefined;
  return raw.slice(1, -1).replace(/\\([\s\S])/g, (_, c: string) => c === "n" ? "\n" : c === "t" ? "\t" : c);
}

/** Split top-level commas while skipping nested expressions and quoted literals. */
export function harloweArguments(source: string, start: number) {
  const args: HarloweArgument[] = [];
  let from = start;
  let depth = 0;
  function push(end: number) {
    const raw = source.slice(from, end);
    args.push({ text: raw.trim(), offset: from + raw.length - raw.trimStart().length });
  }
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (c === '"' || c === "'") {
      const literal = quoted.exec(source.slice(i))?.[0];
      if (!literal) return undefined;
      i += literal.length - 1;
    } else if (c === "(") depth++;
    else if (c === ")" && depth-- === 0) {
      if (args.length || source.slice(from, i).trim()) push(i);
      return { args, end: i + 1 };
    } else if (c === "," && depth === 0) {
      push(i);
      from = i + 1;
    }
  }
  return undefined;
}

const operators: Record<string, string> = { is: "==", "is not": "!=", and: "&&", or: "||", not: "!" };

export function reportArgumentMacros(arg: HarloweArgument, report: Report) {
  for (let i = 0; i < arg.text.length;) {
    const rest = arg.text.slice(i);
    const literal = quoted.exec(rest)?.[0];
    if (literal) { i += literal.length; continue; }
    const macro = harloweMacro.exec(rest);
    if (macro) report(arg.offset + i, macro[1]);
    i += macro?.[0].length ?? 1;
  }
}

export function harloweExpression(source: string, self?: string): Expr | undefined {
  const out: string[] = [];
  let depth = 0;
  for (let i = 0; i < source.length;) {
    const rest = source.slice(i);
    const token = quoted.exec(rest)?.[0] ?? harloweVariable.exec(rest)?.[0]
      ?? /^(?:\s+|\d+(?:\.\d+)?|is\s+not\b|[\p{L}_][\p{L}\p{N}_]*|<=|>=|[()+<>-])/iu.exec(rest)?.[0];
    if (!token || depth > 80 || out.length > 512) return undefined;
    i += token.length;
    if (!token.trim()) continue;
    const literal = harloweString(token);
    const word = token.toLowerCase().replace(/\s+/g, " ");
    if (literal !== undefined) out.push('"' + literal.replace(/["\\]/g, c => "\\" + c) + '"');
    else if (token.startsWith("$") && supportedName.test(token.slice(1))) out.push(token);
    else if (word === "it" && self) out.push("$" + self);
    else if (Object.hasOwn(operators, word)) out.push(operators[word]);
    else if (word === "true" || word === "false" || /^[\d()+<>-]/.test(token)) out.push(word);
    else return undefined;
    if (token === "(") depth++;
    if (token === ")") depth--;
  }
  const parsed = parseExpr(out.join(" "), true);
  return parsed.ok ? parsed.expr : undefined;
}

export function assignmentDefault(expr: Expr, lookup: (name: string) => Value): Value {
  switch (expr.t) {
    case "lit": return expr.v;
    case "var": {
      const source = lookup(expr.ref.name);
      return typeof source === "number" ? 0 : typeof source === "string" ? "" : false;
    }
    case "bin":
      if (expr.op === "-") return 0;
      if (expr.op === "+") return typeof assignmentDefault(expr.l, lookup) === "string" &&
        typeof assignmentDefault(expr.r, lookup) === "string" ? "" : 0;
      return false;
    default: return false;
  }
}
