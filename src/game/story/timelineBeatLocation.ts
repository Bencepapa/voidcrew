import { convertHarlowe, type HarloweTimerRange } from "./storyHarlowe";
import type { TweePassage } from "./storyTweeSource";

/** Find a standalone command inside an unconditional timer hook. Other source stays editable in Twee. */
export function timelineBeatLocation(passage: TweePassage, line: number) {
  const command = passage.body[line]?.trim();
  if (!command || !/^@(?:image|clear|black|camera|blur|glow|sun|hide|show|object)\b/i.test(command) || /[\[\]]/.test(command)) return;
  const start = passage.body.slice(0, line).reduce((offset, text) => offset + text.length + 1, 0);
  const end = start + passage.body[line].length;
  const ranges: HarloweTimerRange[] = [];
  convertHarlowe("", [passage], [], (_, range) => ranges.push(range));
  ranges.sort((a, b) => a.start - b.start);
  const stack: HarloweTimerRange[] = [];
  for (const [blockIndex, range] of ranges.entries()) {
    while (stack.length && stack.at(-1)!.end <= range.start) stack.pop();
    stack.push(range);
    if (start <= range.bodyStart || end >= range.end - 1) continue;
    if (ranges.some(nested => nested.start > range.start && nested.start < start && nested.end > end)) continue;
    if (stack.some((timer, index) => timer.depth !== index)) return;
    const lineIndex = passage.body.join("\n").slice(range.bodyStart, start).split("\n").length - 1;
    return { blockIndex, lineIndex, atMs: stack.reduce((time, timer) => time + timer.ms, 0) };
  }
}
