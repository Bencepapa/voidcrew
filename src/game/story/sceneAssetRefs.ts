import { allNodes, type StoryFile } from "./storyParse";

interface SceneAssetRef { kind: "image" | "sound"; id: string; passage: string; line?: number }

export function sceneAssetRefs(file: StoryFile): SceneAssetRef[] {
  return Object.values(file.passages).flatMap(passage => {
    if (!passage.header.scene) return [];
    return allNodes(passage.nodes).flatMap<SceneAssetRef>(node => {
      if (node.k !== "cmd") return [];
      const { cmd } = node;
      const at = { passage: passage.name, line: node.line };
      if (cmd.kind === "image" && cmd.src) return [{ ...at, kind: "image" as const, id: cmd.src }];
      if ((cmd.kind === "sfx" || cmd.kind === "ambient") && cmd.id) return [{ ...at, kind: "sound" as const, id: cmd.id }];
      return [];
    });
  });
}
