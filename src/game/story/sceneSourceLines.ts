// Which source line of a `@scene` passage each beat came from, and back. The engine reorders the beats by time
// (`(after:)` hooks), so the beats are matched to the body's lines by kind and key, in order. Pure code.
import { sceneBeatTimes, type SceneBeat } from "./storyScene";

type Kind = Exclude<SceneBeat["k"], "wait"> | "wait";

const commandKind: Record<string, Kind> = {
  party: "notice", move: "walk", place: "place", show: "hide", hide: "hide", black: "black", image: "image", camera: "camera",
  glow: "glow", blur: "blur", sun: "sun", object: "object", clear: "clear", sfx: "sfx", ambient: "ambient", wait: "wait",
};

/** The beat a body line would give (none: not a scene beat), and its key (text, id or target). */
export function sceneLineKind(raw: string): { kind: Kind; key?: string } | undefined {
  let line = raw.trim();
  for (let hook; (hook = /^\(\s*after\s*:[^)]*\)\s*\[/i.exec(line));) line = line.slice(hook[0].length).trim();
  line = line.replace(/\]\s*$/, "").trim();
  if (!line) return;
  const command = /^@(\w+)\s*(\S*)(.*)$/.exec(line);
  if (command) {
    const kind = commandKind[command[1].toLowerCase()];
    if (!kind || kind === "notice" && /\bquiet\b/i.test(command[3])) return;
    const key = kind === "notice" ? command[3].trim().split(/\s+/)[0] : command[2];
    return { kind, ...(key && { key }) };
  }
  const macro = /^\(\s*\$?(sfx|ambient)\s*:\s*(?:"([^"]*)"|'([^']*)')?/i.exec(line);
  if (macro) return { kind: macro[1].toLowerCase() as Kind, ...(macro[2] ?? macro[3] ? { key: macro[2] ?? macro[3] } : {}) };
  if (/^[([<{]|^\$|^\/\//.test(line)) return;
  const spoken = /^([\p{L}\p{N}_-]+)\s*:\s*(.*)$/u.exec(line);
  return { kind: "line", key: (spoken ? spoken[2] : line).trim() };
}

function beatKey(beat: SceneBeat): string | undefined {
  switch (beat.k) {
    case "line": return beat.text.trim();
    case "sfx": return beat.id;
    case "ambient": return beat.id;
    case "image": return beat.src;
    case "hide": case "object": return beat.target;
    case "notice": return beat.who;
  }
}

/** For every beat, the index of its line in `body` (the passage's lines after the `::` header); waits and beats
 * the engine adds itself get none. */
export function sceneBeatLines(body: readonly string[], beats: readonly SceneBeat[]): (number | undefined)[] {
  const kinds = body.map(sceneLineKind);
  const used = new Set<number>();
  const result: (number | undefined)[] = beats.map(() => undefined);
  // keyed matches first, so a beat the engine adds (an ambient reset) does not take an authored line
  for (const keyed of [true, false]) for (const [index, beat] of beats.entries()) {
    if (beat.k === "wait" || result[index] !== undefined) continue;
    const key = beatKey(beat)?.toLowerCase();
    if (keyed && key === undefined) continue;
    const found = kinds.findIndex((kind, i) => !used.has(i) && kind?.kind === beat.k
      && (!keyed || kind.key?.toLowerCase() === key));
    if (found < 0) continue;
    used.add(found);
    result[index] = found;
  }
  return result;
}

/** The beat a body line starts, for "play to here": the line's own beat, else the first beat of a later line. */
export function sceneBeatForLine(lines: readonly (number | undefined)[], line: number): number | undefined {
  let best: number | undefined;
  for (const [beat, at] of lines.entries()) {
    if (at === undefined || at < line) continue;
    if (best === undefined || at < lines[best]! || at === lines[best] && beat < best) best = beat;
  }
  return best;
}

/** The beat playing at `ms`: the last non-wait beat at or before it (none before the first). */
export function sceneBeatAtTime(beats: readonly SceneBeat[], ms: number): number | undefined {
  const times = sceneBeatTimes(beats);
  let found: number | undefined;
  for (const [i, beat] of beats.entries()) {
    if (times[i] > ms) break;
    if (beat.k !== "wait") found = i;
  }
  return found;
}
