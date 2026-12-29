import { allNodes, type StoryFile } from "./storyParse";

/** What a line of a scene says and who says it: `NAME: text`, or `NAME (mood): text` (the mood picks the portrait). */
export function saidBy(line: string): { speaker: string; mood?: string; text: string } | undefined {
  const said = /^(\p{Lu}[\p{Lu}\p{N}_-]+)(?:\s+\((\p{Ll}+)\))?:\s+(.+)$/u.exec(line);
  if (!said) return undefined;
  const mood = said[2]?.normalize("NFD").replace(/\p{M}/gu, "");
  return { speaker: said[1].toLowerCase(), ...(mood && { mood }), text: said[3] };
}

/** Every speaker and mood of a story file, to have their portraits in before the first of them speaks. */
export function scenePortraits(file: StoryFile): { speaker: string; mood?: string }[] {
  const found = new Map<string, { speaker: string; mood?: string }>();
  for (const passage of Object.values(file.passages)) for (const node of allNodes(passage.nodes)) {
    if (node.k !== "text") continue;
    for (const line of node.text.split("\n")) {
      const said = saidBy(line.trim());
      if (said) found.set(`${said.speaker}-${said.mood ?? ""}`, { speaker: said.speaker, ...(said.mood && { mood: said.mood }) });
    }
  }
  return [...found.values()];
}
