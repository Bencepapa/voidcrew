import { parseHeader } from "../dialogue";

export interface TweePassage {
  name: string;
  tags: string[];
  line: number;
  body: string[];
}

export function readTweeSource(source: string) {
  const passages: TweePassage[] = [];
  const preamble: string[] = [];
  const lines = source.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  for (const [index, line] of lines.entries()) {
    if (line.startsWith("::")) passages.push({ ...parseHeader(line.slice(2)), line: index + 1, body: [] });
    else (passages.at(-1)?.body ?? preamble).push(line);
  }
  return { passages, preamble };
}

export const harloweMacro = /^\(\s*([$\p{L}_][\p{L}\p{N}_-]*)\s*:/u;
// Without a Harlowe StoryData only real macro names count: prose like "(psst: ...)" stays plain dialogue.
const macroSomewhere = new RegExp(harloweMacro.source.slice(1), "u");
const knownMacro = /\(\s*(?:set|put|if|unless|else-if|else|print|link|link-goto|link-reveal|go-to|display|either|random)\s*:/i;
export const harloweVariable = /^\$(?!\p{N})[\p{L}\p{N}_]+/u;
/** passages the game leaves out: Harlowe's debug ones and those marked `twine-only` (sound macros, a Twine start page) */
export const debugPassage = (passage: TweePassage) => passage.tags.some(tag => /^(?:debug-|twine-only$)/i.test(tag));
export const lifecycleTag = /^(?:startup|header|footer)$/i;

export function tweeDialect(passages: readonly TweePassage[]): "dialogue" | "story" | "harlowe" {
  const metadata = passages.find(p => p.name === "StoryData")?.body.join("\n");
  let format: string | undefined;
  if (metadata) {
    try {
      const data: unknown = JSON.parse(metadata);
      if (data && typeof data === "object" && "format" in data && typeof data.format === "string") format = data.format;
    } catch { /* Continue detecting text-style Twee with missing or malformed metadata. */ }
  }
  const playable = passages.filter(p => p.name !== "StoryTitle" && p.name !== "StoryData");
  const gameplay = playable.some(p => p.name === "FileData" || p.body.some(line => /^\s*@npc[\t ]+\S/i.test(line)));
  if (format && format.toLowerCase() !== "harlowe") return gameplay ? "story" : "dialogue";
  const macros = playable.some(p => (format ? macroSomewhere : knownMacro).test(p.body.map(line => /^\s*@/.test(line) ? "@" : line).join("\n")));
  const timedScene = playable.some(p => p.body.some(line => /^\s*@scene\b/i.test(line)) &&
    p.body.some(line => /^\s*\(\s*(?:after|\$sfx|\$ambient)\s*:/i.test(line)));
  const harloweSignals = playable.some(p => debugPassage(p) || p.tags.some(tag => lifecycleTag.test(tag))
    || p.body.some(line => /^\s*@bind\b/i.test(line)));
  const harloweHeaders = playable.some(p => p.body.some(line => /^\s*@on\b/i.test(line)));
  if (macros || timedScene || harloweSignals || (format && (gameplay || harloweHeaders))) return "harlowe";
  return gameplay ? "story" : "dialogue";
}
