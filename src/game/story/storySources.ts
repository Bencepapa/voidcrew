import { parseHeader } from "../dialogue";
import type { StorySource } from "./storyBundle";
import type { StoryBundle } from "./storyParse";

export function isStoryTwee(twee: string): boolean {
  let inPassage = false;
  for (const line of twee.replace(/^\uFEFF/, "").split(/\r\n?|\n/)) {
    if (line.startsWith("::")) {
      const { name } = parseHeader(line.slice(2));
      if (name === "FileData") return true;
      inPassage = name !== "StoryTitle" && name !== "StoryData";
    } else if (inPassage && /^\s*@npc[\t ]+\S/i.test(line)) return true;
  }
  return false;
}

export function mergeStorySources(...layers: readonly (readonly StorySource[])[]): StorySource[] {
  const sources = new Map<string, StorySource>();
  for (const layer of layers) for (const source of layer) sources.set(source.id, source);
  return [...sources.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export const baseNpcType = (type: string): string => type.replace(/\d+$/, "");

export function storyNpcBindings(bundle: StoryBundle, type: string): { file: string; passage: string }[] {
  const base = baseNpcType(type);
  return bundle.order.flatMap(id => {
    const file = bundle.files[id];
    return file.entries.filter(name => {
      const { npc } = file.passages[name].header;
      return npc === type || npc === base;
    }).map(passage => ({ file: id, passage }));
  });
}
