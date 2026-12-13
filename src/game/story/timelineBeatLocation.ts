import { convertHarlowe, type HarloweTimerRange } from "./storyHarlowe";
import { sceneLineKind } from "./sceneSourceLines";
import type { TweePassage } from "./storyTweeSource";

function locationsIn(passage: TweePassage) {
  const body = passage.body.join("\n");
  const offsets = [0];
  for (const text of passage.body) offsets.push(offsets.at(-1)! + text.length + 1);
  const ranges: HarloweTimerRange[] = [];
  convertHarlowe("", [passage], [], (_, range) => ranges.push(range));
  ranges.sort((a, b) => a.start - b.start);
  const stack: HarloweTimerRange[] = [];
  const timers = ranges.map((range, blockIndex) => {
    while (stack.length && stack.at(-1)!.end <= range.start) stack.pop();
    stack.push(range);
    return { ...range, blockIndex, atMs: stack.reduce((time, timer) => time + timer.ms, 0),
      guarded: stack.some((timer, index) => timer.depth !== index) };
  }).reverse();
  return (line: number) => {
    const command = passage.body[line]?.trim();
    if (!command || !/^@(?:image|clear|black|camera|blur|glow|sun|hide|show|object)\b/i.test(command) || /[\[\]]/.test(command)) return;
    const start = offsets[line];
    const end = offsets[line + 1] - 1;
    const timer = timers.find(timer => timer.bodyStart < start && end < timer.end - 1);
    if (!timer || timer.guarded) return;
    return { blockIndex: timer.blockIndex, lineIndex: body.slice(timer.bodyStart, start).split("\n").length - 1, atMs: timer.atMs };
  };
}

/** Find a standalone command inside an unconditional timer hook. Other source stays editable in Twee. */
export function timelineBeatLocation(passage: TweePassage, line: number) {
  return locationsIn(passage)(line);
}

export function editableTimelineBeats(passage: TweePassage) {
  const keys = passage.body.map(line => {
    const beat = sceneLineKind(line);
    return beat && JSON.stringify([beat.kind, beat.key?.toLowerCase()]);
  });
  const counts = new Map<string, number>();
  for (const key of keys) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  const locate = locationsIn(passage);
  return keys.map((key, index) => key && counts.get(key) === 1 ? locate(index) : undefined);
}
