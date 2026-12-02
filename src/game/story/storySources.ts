import type { StorySource } from "./storyBundle";
import type { StoryBundle } from "./storyParse";
import { readTweeSource, tweeDialect } from "./storyTweeSource";

export function isStoryTwee(twee: string): boolean {
  return tweeDialect(readTweeSource(twee).passages) !== "dialogue";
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
