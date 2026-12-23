// Parser of the story-engine Twee dialect (concept/story-example/README.md) on top of the dialogue parser's header/link helpers.
// Pure code. Nothing throws: every complaint is a StoryProblem, and a bad expression is kept as an ExprRef with its error.
import { isWindowAction, type WindowAction, type WindowFace } from "../windowGlass";
import type { Direction } from "../types";
import { diagnostic, withCommandLine, type StoryDiagnostic } from "./storyDiagnostics";
import { parseLink } from "../dialogue";
import { EMPTY_CONTEXT, evalExpr, parseExpr, type Expr, type ExprError, type Value, type VarRef } from "./expr";
import type { FileKind } from "./state";
import { CAMERA_KEYS, MOVE_KEYS, GLOW_KEYS, type SceneGlow, type CameraPose, type ObjectMove, type ScenePlace } from "./storyScene";
import { convertHarlowe, type LocatedStoryLine } from "./storyHarlowe";
import { readTweeSource, tweeDialect } from "./storyTweeSource";

export interface StoryProblem extends StoryDiagnostic { severity: "error" | "warning"; file: string; passage?: string; line?: number }

/** An expression as written plus its parse result (src is kept for messages and the debug panel). */
export interface ExprRef { src: string; expr?: Expr; error?: ExprError; line?: number }
export interface SetCommand { kind: "set"; target: VarRef; op: "=" | "+=" | "-="; value: ExprRef }

export type StoryCommand =
  | { kind: "end" }
  | { kind: "shop"; shop?: string }
  | SetCommand
  | { kind: "give" | "take"; item: string; n: number }
  | { kind: "reward"; what: string; n: number }
  | { kind: "quest"; action: "start" | "done" | "fail"; id: string }
  | { kind: "emit"; event: string; arg?: string }
  | { kind: "endchapter"; target?: string }
  | { kind: "goto"; target: string; replaceText?: true }
  /** `@stat who STAT +N [10m]`: who is a crew id, "active" or "all"; the duration is play minutes */
  | { kind: "stat"; who: string; stat: string; delta: number; durationMs?: number }
  | { kind: "party"; action: "join" | "leave"; who: string; quiet?: true }
  | { kind: "roll"; who: string; stat: string; target: number; success: string; fail: string }
  /** scene presentation (see storyScene.ts) */
  | { kind: "black"; on: boolean; ms: number }
  /** `@image name [seconds]` / `@image off [seconds]` */
  | { kind: "image"; src?: string; ms: number }
  /** `@move [cells]`: the party steps that many cells forward (default 1) */
  | { kind: "move"; cells: number }
  | { kind: "place"; at: ScenePlace }
  /** `@map id`: the party goes to that map's start, once the talk or scene is over */
  | { kind: "map"; map: string }
  /** `@clear`: the line on screen goes away */
  | { kind: "clear" }
  /** `@lightning`: one lightning strike on the map (see render/lightning.ts) */
  | { kind: "lightning" }
  /** `@approach uid`: that NPC walks up to the party from the side */
  | { kind: "approach"; target: string; away?: true }
  /** `@hide prop` / `@show prop` */
  | { kind: "hide"; target: string; on: boolean }
  | { kind: "sfx"; id: string }
  | { kind: "wait"; ms: number }
  /** a looping background sound; none: silence (Harlowe `($ambient:)`) */
  | { kind: "ambient"; id?: string }
  /** `@camera pose [seconds]`; no pose: `@camera game` */
  | { kind: "camera"; pose?: string; ms: number }
  /** `@glow [strength= rays= threshold= source=prop time=]`, `@glow off [seconds]` */
  | { kind: "glow"; glow?: SceneGlow; ms: number }
  | { kind: "blur"; amount: number; ms: number }
  | ({ kind: "glass"; action: WindowAction } & WindowFace)
  | { kind: "sun"; amount: number; ms: number }
  | { kind: "object"; target: string; move: ObjectMove; ms: number }
  /** who says the following lines of a scene; none: the narrator */
  | { kind: "as"; who?: string }
  /** `@name who New name`: the story's name for a character */
  | { kind: "name"; who: string; name: string }
  | { kind: "unknown"; raw: string };

export type StoryNode = { line?: number } & (
  | { k: "text"; text: string; inline?: true }
  | { k: "print"; value: ExprRef }
  | { k: "setBatch"; edits: { cmd: SetCommand; line: number }[] }
  | { k: "choice"; label: string; to: string; guard?: ExprRef }
  | { k: "cmd"; cmd: StoryCommand }
  | { k: "if"; cond: ExprRef; then: StoryNode[]; else: StoryNode[] }
  /** Harlowe `(after:)`: runs `ms` after the passage (or the enclosing block) started */
  | { k: "after"; ms: number; nodes: StoryNode[] });

export interface PassageHeader {
  npc?: string;
  overlay: boolean;
  /** an `[on]` passage with `@window`: opened as a dialogue window, not only logged */
  window: boolean;
  /** `@scene`: played step by step, locking the game */
  scene?: true;
  when?: ExprRef;
  priority: number;
  once: boolean;
  on?: { event: string; arg?: string };
  speaker?: string;
  reply?: { id: string; delayMs: number };
  title?: string;
  goal?: string;
  readyWhen?: ExprRef;
  fate?: string;
  chapter?: string;
  nexts: { target: string; when?: ExprRef }[];
}

export interface StoryPassage { name: string; tags: string[]; header: PassageHeader; nodes: StoryNode[] }

export interface QuestDef { id: string; passage: string; title: string; goal: string; readyWhen?: ExprRef; fate?: string }
export interface ChainRule { chapter: string; passage: string; nexts: { target: string; when?: ExprRef }[] }

export interface StoryFile {
  id: string;
  title: string;
  kind: FileKind;
  harlowe?: true;
  bindings?: ReadonlyMap<string, string>;
  sourceLines?: ReadonlyMap<string, number>;
  vars: Record<string, Value>;
  returns: string[];
  /** `@campose name key=value ...` */
  camposes: Record<string, CameraPose>;
  start?: string;
  passages: Record<string, StoryPassage>;
  /** passage names in file order */
  order: string[];
  /** passages with `@npc` (NPC entries) */
  entries: string[];
  /** `[on]` passages */
  handlers: string[];
  /** `[banter]` passages */
  banters: string[];
  quests: QuestDef[];
  chain: ChainRule[];
  problems: StoryProblem[];
}

export interface StoryBundle {
  files: Record<string, StoryFile>;
  /** file ids in the order they were given (the order that breaks ties between entries) */
  order: string[];
  /** the campaign file's id */
  campaign?: string;
}

const HEADER_WORDS = new Set(["npc", "overlay", "window", "scene", "when", "priority", "once", "on", "speaker", "reply", "title", "goal", "ready_when", "fate", "chapter", "next"]);

export const exprRef = (src: string): ExprRef => {
  const r = parseExpr(src);
  return r.ok ? { src, expr: r.expr } : { src, error: r.error };
};

const emptyHeader = (): PassageHeader => ({ overlay: false, window: false, priority: 0, once: false, nexts: [] });

export const questIdOf = (passageName: string): string => passageName.replace(/^quest\s+/i, "").trim();

/** `key=number` words over the allowed keys; undefined when one is neither */
function parseKeys<K extends string>(words: readonly string[], keys: readonly K[]): Partial<Record<K, number>> | undefined {
  const out: Partial<Record<K, number>> = {};
  for (const word of words) {
    const m = /^(\w+)=(-?\d+(?:\.\d+)?)s?$/.exec(word);
    if (!m || !(keys as readonly string[]).includes(m[1])) return undefined;
    out[m[1] as K] = Number(m[2]);
  }
  return out;
}

function parseDelay(s: string | undefined): number | undefined {
  const m = /^(\d+(?:\.\d+)?)(ms|s)?$/.exec(s ?? "");
  if (!m) return undefined;
  return Math.round(Number(m[1]) * (m[2] === "ms" ? 1 : 1000));
}

class Ctx {
  line?: number;
  constructor(private file: string, private passage: string | undefined, private problems: StoryProblem[]) {}
  report(severity: StoryProblem["severity"], issue: StoryDiagnostic) {
    this.problems.push({ severity, file: this.file, passage: this.passage, ...issue, ...(this.line !== undefined && { line: this.line }) });
  }
}

function parseCommand(line: string, c: Ctx): StoryCommand {
  const m = /^@(\S+)\s*(.*)$/.exec(line.trim());
  const word = (m?.[1] ?? "").toLowerCase();
  const rest = (m?.[2] ?? "").trim();
  const parts = rest.split(/\s+/).filter(Boolean);
  const bad = (issue: StoryDiagnostic): StoryCommand => { c.report("error", withCommandLine(issue, line.trim())); return { kind: "unknown", raw: line.trim() }; };
  const count = (s: string | undefined): number | undefined => (s === undefined ? 1 : /^\d+$/.test(s) ? Number(s) : undefined);
  switch (word) {
    case "end": return parts.length === 0 ? { kind: "end" } : bad(diagnostic("endArguments")`@end takes no arguments`);
    case "shop": return parts.length <= 1 ? (parts[0] ? { kind: "shop", shop: parts[0] } : { kind: "shop" }) : bad(diagnostic("shopArguments")`@shop takes at most one id`);
    case "set": {
      const s = /^([A-Za-z_][\w.-]*)\s*(\+=|-=|=)\s*(.+)$/.exec(rest);
      if (!s) return bad(diagnostic("setSyntax")`Malformed @set (want \`@set name = expression\`)`);
      const dot = s[1].indexOf(".");
      const target: VarRef = dot < 0 ? { name: s[1] } : { scope: s[1].slice(0, dot), name: s[1].slice(dot + 1) };
      return { kind: "set", target, op: s[2] as "=" | "+=" | "-=", value: exprRef(s[3]) };
    }
    case "give":
    case "take": {
      const n = count(parts[1]);
      return parts.length >= 1 && parts.length <= 2 && n !== undefined ? { kind: word, item: parts[0], n } : bad(diagnostic("itemSyntax")`Malformed @${word} (want \`@${word} item [n]\`)`);
    }
    case "reward": {
      const n = count(parts[1]);
      return parts.length === 2 && n !== undefined ? { kind: "reward", what: parts[0], n } : bad(diagnostic("rewardSyntax")`Malformed @reward (want \`@reward credits n\`)`);
    }
    case "quest":
      return parts.length === 2 && ["start", "done", "fail"].includes(parts[0])
        ? { kind: "quest", action: parts[0] as "start" | "done" | "fail", id: parts[1] }
        : bad(diagnostic("questSyntax")`Malformed @quest (want \`@quest start|done|fail id\`)`);
    case "emit": return parts.length >= 1 && parts.length <= 2 ? { kind: "emit", event: parts[0], arg: parts[1] } : bad(diagnostic("emitSyntax")`Malformed @emit (want \`@emit event [arg]\`)`);
    case "endchapter": return parts.length <= 1 ? { kind: "endchapter", target: parts[0] } : bad(diagnostic("endChapterSyntax")`Malformed @endchapter (want \`@endchapter [chapter-file]\`)`);
    case "goto": return rest ? { kind: "goto", target: rest } : bad(diagnostic("gotoSyntax")`Malformed @goto (want \`@goto file/Passage\`)`);
    case "stat": {
      const s = /^(\S+)\s+(\S+)\s+([+-]\d+)(?:\s*\[?\s*(\d+(?:\.\d+)?)\s*([mh])\s*\]?)?$/.exec(rest);
      if (!s) return bad(diagnostic("statSyntax")`Malformed @stat (want \`@stat who STAT +N|-N [10m]\`)`);
      const durationMs = s[4] === undefined ? undefined : Math.round(Number(s[4]) * (s[5] === "h" ? 3_600_000 : 60_000));
      return { kind: "stat", who: s[1], stat: s[2], delta: Number(s[3]), durationMs };
    }
    case "party": {
      const p = /^(join|leave)\s+(\S+?)(\s+quiet)?$/.exec(rest);
      return p ? { kind: "party", action: p[1] as "join" | "leave", who: p[2], ...(p[3] && { quiet: true as const }) } : bad(diagnostic("partySyntax")`Malformed @party (want \`@party join|leave who [quiet]\`)`);
    }
    case "roll": {
      const r = /^(\S+)\s+(\S+)\s+(-?\d+)\s*->\s*(\S+)\s*\|\s*(\S+)$/.exec(rest);
      return r
        ? { kind: "roll", who: r[1], stat: r[2], target: Number(r[3]), success: r[4], fail: r[5] }
        : bad(diagnostic("rollSyntax")`Malformed @roll (want \`@roll who STAT target -> Success | Fail\`)`);
    }
    case "black": {
      const b = /^(on|off)(?:\s+(\S+))?$/.exec(rest);
      const ms = b?.[2] === undefined ? (b?.[1] === "off" ? 800 : 0) : parseDelay(b[2]);
      return b && ms !== undefined ? { kind: "black", on: b[1] === "on", ms } : bad(diagnostic("blackSyntax")`Malformed @black (want \`@black on|off [seconds]\`)`);
    }
    case "image": {
      const ms = parts[1] === undefined ? 0 : parseDelay(parts[1]);
      const ok = parts.length >= 1 && parts.length <= 2 && ms !== undefined && /^[\w-]+$/.test(parts[0]);
      return ok ? { kind: "image", ...(parts[0] !== "off" && { src: parts[0] }), ms } : bad(diagnostic("imageSyntax")`Malformed @image (want \`@image name|off [seconds]\`)`);
    }
    case "move": return parts.length <= 1 && /^[1-9]\d?$/.test(parts[0] ?? "1") ? { kind: "move", cells: Number(parts[0] ?? 1) } : bad(diagnostic("moveSyntax")`Malformed @move (want \`@move [cells]\`)`);
    case "place": {
      const facing = parts[2]?.toUpperCase();
      return parts.length === 3 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1]) && /^[NESW]$/.test(facing)
        ? { kind: "place", at: { x: Number(parts[0]), y: Number(parts[1]), facing: facing as ScenePlace["facing"] } }
        : bad(diagnostic("placeSyntax")`Malformed @place (want \`@place x y N|E|S|W\`)`);
    }
    case "map": return parts.length === 1 && /^[\w-]+$/.test(parts[0]) ? { kind: "map", map: parts[0] } : bad(diagnostic("mapSyntax")`Malformed @map (want \`@map map-id\`)`);
    case "clear": return parts.length === 0 ? { kind: "clear" } : bad(diagnostic("clearSyntax")`@clear takes no arguments`);
    case "glass": {
      const [action, rawX, rawY, rawSide] = parts;
      const x = Number(rawX), y = Number(rawY), side = rawSide?.toUpperCase();
      return parts.length === 4 && isWindowAction(action) && /^\d+$/.test(rawX) && /^\d+$/.test(rawY)
        && Number.isSafeInteger(x) && Number.isSafeInteger(y) && /^[NESW]$/.test(side ?? "")
        ? { kind: "glass", action, cell: { x, y }, side: side as Direction }
        : bad(diagnostic("glassSyntax")`Malformed @glass (want \`@glass crack|break|seal x y N|E|S|W\`)`);
    }
    case "approach": case "leave": return parts.length === 1 ? { kind: "approach", target: parts[0], ...(word === "leave" && { away: true as const }) } : bad(diagnostic("approachSyntax")`Malformed @approach (want \`@approach npc-uid\`)`);
    case "lightning": return parts.length === 0 ? { kind: "lightning" } : bad(diagnostic("lightningSyntax")`@lightning takes no arguments`);
    case "hide": case "show":
      return parts.length === 1 ? { kind: "hide", target: parts[0], on: word === "hide" } : bad(diagnostic("hideSyntax")`Malformed @hide / @show (want \`@hide prop\`)`);
    case "wait": {
      const ms = parts.length === 1 ? parseDelay(parts[0]) : undefined;
      return ms !== undefined ? { kind: "wait", ms } : bad(diagnostic("waitSyntax")`Malformed @wait (want \`@wait seconds\`)`);
    }
    case "sfx": return parts.length === 1 && /^[\w-]+$/.test(parts[0]) ? { kind: "sfx", id: parts[0] } : bad(diagnostic("sfxSyntax")`Malformed @sfx (want \`@sfx sound-id\`)`);
    case "as": return parts.length <= 1 ? { kind: "as", who: parts[0] } : bad(diagnostic("asSyntax")`Malformed @as (want \`@as [who]\`)`);
    case "camera": {
      const ms = parts[1] === undefined ? 0 : parseDelay(parts[1]);
      return parts.length >= 1 && parts.length <= 2 && ms !== undefined
        ? { kind: "camera", ...(parts[0] !== "game" && { pose: parts[0] }), ms }
        : bad(diagnostic("cameraSyntax")`Malformed @camera (want \`@camera pose|game [seconds]\`)`);
    }
    case "glow": {
      if (parts[0] === "off") {
        const ms = parts[1] === undefined ? 0 : parseDelay(parts[1]);
        return parts.length <= 2 && ms !== undefined ? { kind: "glow", ms } : bad(diagnostic("glowSyntax")`Malformed @glow (want \`@glow strength= rays= threshold= source= time=\` or \`@glow off [seconds]\`)`);
      }
      const source = parts.find(p => p.startsWith("source="))?.slice(7);
      const values = parseKeys(parts.filter(p => !p.startsWith("source=")), [...GLOW_KEYS, "time"]);
      if (!values || !parts.length) return bad(diagnostic("glowSyntax")`Malformed @glow (want \`@glow strength= rays= threshold= source= time=\` or \`@glow off [seconds]\`)`);
      const { time = 0, ...glow } = values;
      return { kind: "glow", glow: { ...glow, ...(source && { source }) }, ms: Math.round(time * 1000) };
    }
    case "sun": {
      const amount = parts[0] === "down" ? 1 : parts[0] === "up" ? 0
        : /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(parts[0] ?? "") ? Number(parts[0]) : NaN;
      const ms = parts[1] === undefined ? 0 : parseDelay(parts[1]);
      return parts.length <= 2 && amount >= 0 && amount <= 1 && ms !== undefined && Number.isFinite(ms)
        ? { kind: "sun", amount, ms } : bad(diagnostic("sunSyntax")`Malformed @sun (want \`@sun down|up|0..1 [seconds]\`)`);
    }
    case "blur": {
      const amount = Number(parts[0]);
      const ms = parts[1] === undefined ? 0 : parseDelay(parts[1]);
      return parts.length >= 1 && parts.length <= 2 && amount >= 0 && amount <= 1 && ms !== undefined
        ? { kind: "blur", amount, ms } : bad(diagnostic("blurSyntax")`Malformed @blur (want \`@blur 0..1 [seconds]\`)`);
    }
    case "object": {
      const values = parts[1] === "move" ? parseKeys(parts.slice(2), [...MOVE_KEYS, "time"]) : undefined;
      if (!values) return bad(diagnostic("objectSyntax")`Malformed @object (want \`@object prop move forward= side= h= tilt= turn= time=\`)`);
      const { time = 0, ...move } = values;
      return { kind: "object", target: parts[0], move: { forward: 0, side: 0, h: 0, tilt: 0, turn: 0, ...move }, ms: Math.round(time * 1000) };
    }
    case "name": {
      const n = /^(\S+)\s+(.+)$/.exec(rest);
      return n ? { kind: "name", who: n[1], name: n[2].trim() } : bad(diagnostic("nameSyntax")`Malformed @name (want \`@name who New name\`)`);
    }
    default: c.report("warning", diagnostic("unknownCommand")`Unknown command ${line.trim()}`); return { kind: "unknown", raw: line.trim() };
  }
}

function parseHeaderLine(line: string, h: PassageHeader, c: Ctx) {
  const m = /^@(\S+)\s*(.*)$/.exec(line.trim())!;
  const word = m[1].toLowerCase();
  const rest = m[2].trim();
  const parts = rest.split(/\s+/).filter(Boolean);
  const headerExpr = (src: string): ExprRef => ({ ...exprRef(src), ...(c.line !== undefined && { line: c.line }) });
  switch (word) {
    case "npc": if (parts.length === 1) h.npc = parts[0]; else c.report("error", diagnostic("npcArguments")`@npc takes one id: ${line.trim()}`); break;
    case "overlay": h.overlay = true; break;
    case "window": h.window = true; break;
    case "scene": h.scene = true; break;
    case "once": h.once = true; break;
    case "when": h.when = headerExpr(rest); break;
    case "ready_when": h.readyWhen = headerExpr(rest); break;
    case "priority": if (/^-?\d+$/.test(rest)) h.priority = Number(rest); else c.report("error", diagnostic("priorityArguments")`@priority wants a whole number: ${line.trim()}`); break;
    case "on": if (parts.length >= 1 && parts.length <= 2) h.on = { event: parts[0], arg: parts[1] }; else c.report("error", diagnostic("onSyntax")`Malformed @on (want \`@on event [arg]\`): ${line.trim()}`); break;
    case "speaker": if (parts.length === 1) h.speaker = parts[0]; else c.report("error", diagnostic("speakerArguments")`@speaker takes one id: ${line.trim()}`); break;
    case "reply": {
      const delayMs = parseDelay(parts[1] ?? "0");
      if (parts.length >= 1 && parts.length <= 2 && delayMs !== undefined) h.reply = { id: parts[0], delayMs };
      else c.report("error", diagnostic("replySyntax")`Malformed @reply (want \`@reply id 2s\`): ${line.trim()}`);
      break;
    }
    case "title": h.title = rest; break;
    case "goal": h.goal = rest; break;
    case "fate": h.fate = rest; break;
    case "chapter": h.chapter = rest; break;
    case "next": {
      const n = /^(\S+)(?:\s+@if\s+(.+))?$/.exec(rest);
      if (n) h.nexts.push({ target: n[1], when: n[2] ? headerExpr(n[2]) : undefined });
      else c.report("error", diagnostic("nextSyntax")`Malformed @next (want \`@next chapter-file [@if expression]\`): ${line.trim()}`);
      break;
    }
  }
}

function parseNodes(lines: readonly (string | LocatedStoryLine)[], header: PassageHeader, c: Ctx): StoryNode[] {
  const root: StoryNode[] = [];
  type Frame = { node: Extract<StoryNode, { k: "if" }>; inElse: boolean };
  const stack: Frame[] = [];
  const target = (): StoryNode[] => {
    const top = stack[stack.length - 1];
    return top ? (top.inElse ? top.node.else : top.node.then) : root;
  };
  const add = (node: StoryNode) => target().push(c.line === undefined ? node : { ...node, line: c.line });
  for (const entry of lines) {
    c.line = typeof entry === "string" ? undefined : entry.line;
    if (typeof entry !== "string" && "node" in entry) { add(entry.node); continue; }
    if (typeof entry !== "string" && "after" in entry) {
      const nodes = parseNodes(entry.after.body, header, c);
      c.line = entry.line;
      add({ k: "after", ms: entry.after.ms, nodes });
      continue;
    }
    if (typeof entry !== "string" && "branch" in entry) {
      const { cond, then, else: otherwise } = entry.branch;
      const yes = parseNodes(then, header, c);
      const no = parseNodes(otherwise, header, c);
      c.line = entry.line;
      add({ k: "if", cond, then: yes, else: no });
      continue;
    }
    const raw = typeof entry === "string" ? entry : entry.raw;
    const t = raw.trim();
    if (t.startsWith("@")) {
      const word = (/^@(\S+)/.exec(t)?.[1] ?? "").toLowerCase();
      if (word === "if") {
        const node: Extract<StoryNode, { k: "if" }> = {
          k: "if", cond: exprRef(t.slice(3).trim()), then: [], else: [], ...(c.line !== undefined && { line: c.line }),
        };
        target().push(node);
        stack.push({ node, inElse: false });
      } else if (word === "else") {
        const top = stack[stack.length - 1];
        if (!top || top.inElse) c.report("error", diagnostic("elseWithoutIf")`@else without a matching @if`);
        else top.inElse = true;
      } else if (word === "endif") {
        if (!stack.pop()) c.report("error", diagnostic("endIfWithoutIf")`@endif without a matching @if`);
      } else if (HEADER_WORDS.has(word)) parseHeaderLine(t, header, c);
      else add({ k: "cmd", cmd: parseCommand(t, c) });
      continue;
    }
    let hadLink = false;
    const links: { label: string; to: string }[] = [];
    const rest = raw.replace(/\[\[(.+?)\]\]/g, (_, inner: string) => { hadLink = true; links.push(parseLink(inner)); return ""; });
    if (!hadLink) { target().push({ k: "text", text: raw }); continue; }
    let guard: ExprRef | undefined;
    let leftover = rest;
    const g = /^\s*@if\s+(.+)$/.exec(rest);
    if (g) { guard = exprRef(g[1]); leftover = ""; }
    for (const l of links) target().push({ k: "choice", label: l.label, to: l.to, guard });
    if (leftover.trim()) target().push({ k: "text", text: leftover.trimEnd() });
  }
  if (stack.length) {
    c.line = stack[0].node.line;
    c.report("error", diagnostic("ifWithoutEndIf")`${stack.length} @if without @endif`);
  }
  return root;
}

/** Plain text of a nodes list is rendered by the engine (conditions!); this is only for tools that want every line. */
export function allNodes(nodes: StoryNode[], out: StoryNode[] = []): StoryNode[] {
  for (const n of nodes) {
    out.push(n);
    if (n.k === "if") { allNodes(n.then, out); allNodes(n.else, out); }
    if (n.k === "after") allNodes(n.nodes, out);
  }
  return out;
}

const KINDS: FileKind[] = ["campaign", "chapter", "global"];

export function parseStoryFile(source: string, id: string): StoryFile {
  const { passages, preamble } = readTweeSource(source);
  const converted = tweeDialect(passages) === "harlowe" ? convertHarlowe(id, passages, preamble) : undefined;
  const problems = converted?.problems ?? [];
  const raw = converted?.passages ?? passages;

  const file: StoryFile = {
    id, title: id, kind: "global", vars: converted?.vars ?? {}, returns: [], camposes: Object.create(null), passages: Object.create(null), order: [], entries: [], handlers: [], banters: [], quests: [], chain: [], problems,
    ...(converted && { harlowe: true, bindings: converted.bindings, sourceLines: new Map(raw.map(p => [p.name, p.line])) }),
  };
  let sawFileData = false;
  for (const { name, tags: originalTags, body, line } of raw) {
    const rawText = (entry: string | LocatedStoryLine): string => typeof entry === "string" ? entry : "raw" in entry ? entry.raw : "";
    if (name === "StoryTitle") { file.title = body.map(rawText).join(" ").trim() || id; continue; }
    if (name === "StoryData") continue;
    if (name === "FileData") { sawFileData = true; parseFileData(file, body.map(rawText), converted ? line : undefined); continue; }
    const c = new Ctx(id, name, problems);
    if (converted) c.line = line;
    if (name in file.passages) { c.report("error", diagnostic("duplicatePassage")`Duplicate passage name "${name}"`); continue; }
    const header = emptyHeader();
    const nodes = parseNodes(body, header, c);
    if (converted) c.line = line;
    const tags = converted && header.on && !originalTags.includes("on") && !originalTags.includes("banter")
      ? [...originalTags, "on"] : originalTags;
    file.passages[name] = { name, tags, header, nodes };
    file.order.push(name);
    const special = ["on", "banter", "quest", "chapter"].find(t => tags.includes(t));
    if (!special && (header.npc !== undefined)) file.entries.push(name);
    else if (!special && tags.includes("start")) c.report("warning", diagnostic("startWithoutNpc")`Tagged \`start\` but has no @npc: no NPC will use it`);
    if (tags.includes("on")) {
      file.handlers.push(name);
      if (!header.on) c.report("error", diagnostic("missingOn")`An [on] passage needs \`@on event [arg]\``);
    }
    if (tags.includes("banter")) file.banters.push(name);
    if (tags.includes("quest")) {
      file.quests.push({ id: questIdOf(name), passage: name, title: header.title ?? questIdOf(name), goal: header.goal ?? "", readyWhen: header.readyWhen, fate: header.fate });
    }
    if (tags.includes("chapter")) {
      if (!header.chapter) c.report("error", diagnostic("missingChapter")`A [chapter] passage needs \`@chapter file\``);
      else file.chain.push({ chapter: header.chapter, passage: name, nexts: header.nexts });
    }
  }
  if (!converted && !sawFileData && !file.entries.length) problems.push({ severity: "error", file: id, ...diagnostic("missingFileData")`No FileData passage (needs at least \`@kind campaign|chapter|global\`)` });
  return file;
}

function parseFileData(file: StoryFile, body: string[], headerLine?: number) {
  const c = new Ctx(file.id, "FileData", file.problems);
  let sawKind = false;
  for (const [index, line] of body.entries()) {
    if (headerLine !== undefined) c.line = headerLine + index + 1;
    const t = line.trim();
    if (!t) continue;
    const m = /^@(\S+)\s*(.*)$/.exec(t);
    if (!m) { c.report("warning", diagnostic("fileDataText")`Unexpected text in FileData: ${t}`); continue; }
    const word = m[1].toLowerCase();
    const rest = m[2].trim();
    if (word === "kind") {
      sawKind = true;
      if (KINDS.includes(rest as FileKind)) file.kind = rest as FileKind;
      else c.report("error", diagnostic("unknownFileKind")`Unknown @kind "${rest}" (campaign, chapter or global)`);
    } else if (word === "var") {
      const v = /^([A-Za-z_][\w-]*)(?:\s*=\s*(.+))?$/.exec(rest);
      if (!v) { c.report("error", diagnostic("varSyntax")`Malformed @var: ${t}`); continue; }
      if (Object.hasOwn(file.vars, v[1])) c.report("error", diagnostic("duplicateVar")`Duplicate @var "${v[1]}"`);
      const r = v[2] === undefined ? undefined : parseExpr(v[2]);
      if (r && !r.ok) c.report("error", diagnostic("badVarValue")`Malformed @var value: ${r.error}`);
      Object.defineProperty(file.vars, v[1], {
        value: r?.ok ? evalExpr(r.expr, EMPTY_CONTEXT) : false, enumerable: true, configurable: true, writable: true,
      });
    } else if (word === "returns") {
      file.returns.push(...rest.split(/[\s,]+/).filter(Boolean));
    } else if (word === "campose") {
      const [name, ...words] = rest.split(/\s+/);
      const values = name && name !== "game" ? parseKeys(words, CAMERA_KEYS) : undefined;
      if (values) file.camposes[name] = { forward: 0, side: 0, h: 0, pitch: 0, yaw: 0, ...values };
      else c.report("error", diagnostic("camposeSyntax")`Malformed @campose: ${t}`);
    } else if (word === "start") file.start = rest;
    else c.report("warning", diagnostic("unknownFileDataCommand")`Unknown FileData command ${t}`);
  }
  if (!sawKind && !file.harlowe) c.report("error", diagnostic("missingKind")`FileData has no @kind`);
}

export function buildBundle(sources: readonly { id: string; twee: string }[]): { bundle: StoryBundle; problems: StoryProblem[] } {
  const bundle: StoryBundle = { files: Object.create(null), order: [] };
  const problems: StoryProblem[] = [];
  for (const s of sources) {
    if (s.id in bundle.files) { problems.push({ severity: "error", file: s.id, ...diagnostic("duplicateFile")`Duplicate file id "${s.id}"` }); continue; }
    const f = parseStoryFile(s.twee, s.id);
    bundle.files[s.id] = f;
    bundle.order.push(s.id);
    problems.push(...f.problems);
  }
  const campaigns = bundle.order.filter(id => bundle.files[id].kind === "campaign");
  bundle.campaign = campaigns[0];
  if (campaigns.length > 1) problems.push({ severity: "error", file: campaigns[1], ...diagnostic("duplicateCampaign")`More than one campaign file (${campaigns.join(", ")})` });
  return { bundle, problems };
}

/** A link or @goto target: a passage of the same file, or `file/Passage`. */
export function resolveTarget(bundle: StoryBundle, fileId: string, to: string): { file: string; passage: string } | undefined {
  if (bundle.files[fileId] && to in bundle.files[fileId].passages) return { file: fileId, passage: to };
  const slash = to.indexOf("/");
  if (slash > 0) {
    const f = bundle.files[to.slice(0, slash)];
    const p = to.slice(slash + 1).trim();
    if (f && p in f.passages) return { file: f.id, passage: p };
  }
  return undefined;
}
