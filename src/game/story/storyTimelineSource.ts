import { convertHarlowe, type HarloweTimerRange } from "./storyHarlowe";
import { readTweeSource } from "./storyTweeSource";

interface BeatLocation {
  /** Timer index in passage source order, including nested timers. */
  blockIndex: number;
  /** Physical line within the hook body, starting on the same line as the opening bracket. */
  lineIndex: number;
}

export type StoryTimelineEdit = { passage: string } & (
  | ({ kind: "move"; atMs: number } & BeatLocation)
  | ({ kind: "duration"; durationMs: number } & BeatLocation)
  | { kind: "insert"; atMs: number; line: string }
  | ({ kind: "delete" } & BeatLocation)
);

interface Timer extends HarloweTimerRange {
  atMs: number;
  parent?: Timer;
  guarded: boolean;
}

interface Replacement { start: number; end: number; text: string }

function seconds(ms: number): string {
  if (!Number.isSafeInteger(ms) || ms < 0) throw new RangeError("Expected non-negative whole milliseconds");
  return String(ms / 1000);
}

const usesNamedDuration = (line: string) => /^\s*@(?:object\s+\S+\s+move\b|glow\s+(?!off(?:\s|$)))/i.test(line);
const positionalDuration = /^\s*@(black|image|camera|blur|glow|sun)\s+\S+(?:[\t ]+(?<duration>\S+))?[\t ]*$/di;
export const supportsTimelineDuration = (line: string) => usesNamedDuration(line) || positionalDuration.test(line);

function changeDuration(line: string, durationMs: number): string {
  const value = seconds(durationMs);
  const keyed = usesNamedDuration(line);
  const argument = keyed
    ? /(?<=\s)time=(?<duration>\S+)/di.exec(line)
    : positionalDuration.exec(line);
  if (!keyed && !argument) throw new RangeError("This beat has no duration argument");
  const span = argument?.indices?.groups?.duration;
  if (span) {
    const [start, end] = span;
    const existing = line.slice(start, end);
    const scale = existing.endsWith("ms") ? 1 : 1000;
    if (Math.round(Number(existing.replace(/m?s$/, "")) * scale) === durationMs) return line;
    return line.slice(0, start) + value + line.slice(end);
  }
  const defaultMs = /^\s*@black\s+off\s*$/i.test(line) ? 800 : 0;
  if (durationMs === defaultMs) return line;
  return line.trimEnd() + (keyed ? " time=" : " ") + value + line.slice(line.trimEnd().length);
}

export function applyEdit(source: string, edit: StoryTimelineEdit): string {
  const { passages } = readTweeSource(source);
  const passage = passages.find(p => p.name === edit.passage);
  if (!passage) throw new RangeError("Unknown passage");

  const ranges: HarloweTimerRange[] = [];
  convertHarlowe("", [passage], [], (_, range) => ranges.push(range));
  const timers: Timer[] = [];
  const stack: Timer[] = [];
  for (const range of ranges.sort((a, b) => a.start - b.start)) {
    while (stack.length && stack.at(-1)!.end <= range.start) stack.pop();
    const parent = stack.at(-1);
    const timer = { ...range, parent, atMs: (parent?.atMs ?? 0) + range.ms,
      guarded: range.depth !== (parent ? parent.depth + 1 : 0) || !!parent?.guarded };
    timers.push(timer);
    stack.push(timer);
  }

  const offsets = [0];
  const newlines = [...source.matchAll(/\r\n|\r|\n/g)];
  for (const match of newlines) offsets.push(match.index + match[0].length);
  const eol = newlines[passage.line - 1]?.[0] ?? newlines[0]?.[0] ?? "\n";
  const body = passage.body.join("\n");
  const bodyStart = offsets[passage.line] ?? source.length;
  const bodyLines = [...body.matchAll(/\n/g)].map(match => match.index);
  const rawOffset = (offset: number) => {
    const next = bodyLines.findIndex(index => index >= offset);
    const line = next < 0 ? bodyLines.length : next;
    return (offsets[passage.line + line] ?? bodyStart) + offset - (line ? bodyLines[line - 1] + 1 : 0);
  };

  const replacements: Replacement[] = [];
  let previous: Timer | undefined;
  let line: string;
  if (edit.kind === "insert") {
    line = edit.line;
    if (!line.trim() || /[\r\n]|^\s*::/.test(line)) throw new RangeError("Expected one beat line");
  } else {
    previous = timers[edit.blockIndex];
    if (!previous) throw new RangeError("Unknown timer block");
    const start = rawOffset(previous.bodyStart);
    const end = rawOffset(previous.end - 1);
    const lines = [...source.slice(start, end).matchAll(/([^\r\n]*)(\r\n|\r|\n|$)/g)];
    const located = Number.isInteger(edit.lineIndex) && lines[edit.lineIndex];
    if (!located || !located[1].trim()) throw new RangeError("Unknown beat line");
    line = located[1];
    const from = start + located.index;
    const to = from + located[0].length;
    if (timers.some(timer => timer.start > previous!.start && timer.end < previous!.end
      && rawOffset(timer.start) < to && rawOffset(timer.end) > from)) throw new RangeError("Select a line in the nested timer");
    if (edit.kind === "move" && previous.atMs === edit.atMs) return source;
    if (edit.kind === "duration") {
      const updated = changeDuration(line, edit.durationMs);
      return updated === line ? source : source.slice(0, from) + updated + source.slice(from + line.length);
    }
    if (edit.kind === "move" && previous.guarded) throw new RangeError("Cannot move a beat out of a conditional hook");
    const remaining = source.slice(start, from) + source.slice(to, end);
    if (!remaining.trim()) replacements.push({ start: rawOffset(previous.start), end: end + 1, text: "" });
    else replacements.push({ start: from, end: to, text: from === start && !/^[\r\n]/.test(remaining) ? eol : "" });
  }

  if (edit.kind !== "delete") {
    const time = seconds(edit.atMs);
    const destination = [...timers].reverse().find(timer => timer.atMs === edit.atMs && !timer.guarded
      && !(previous && timer.start < previous.start && timer.end > previous.end));
    if (destination) {
      const start = rawOffset(destination.bodyStart);
      const end = rawOffset(destination.end - 1);
      const existing = source.slice(start, end);
      if (existing && !/^[\r\n]/.test(existing)) replacements.push({ start, end: start, text: eol });
      const prefix = /[\r\n]$/.test(existing) ? "" : eol;
      replacements.push({ start: end, end, text: prefix + line + eol });
    } else {
      const end = rawOffset(body.trimEnd().length);
      const prefix = end === bodyStart && /[\r\n]$/.test(source.slice(0, end)) ? "" : eol;
      const suffix = source.startsWith("::", end) ? eol : "";
      replacements.push({ start: end, end, text: prefix + "(after: " + time + "s)[" + eol + line + eol + "]" + suffix });
    }
  }

  for (const { start, end, text } of replacements.sort((a, b) => b.start - a.start)) {
    source = source.slice(0, start) + text + source.slice(end);
  }
  return source;
}
