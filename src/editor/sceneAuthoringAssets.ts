import { SAMPLE_IDS } from "../audio/samples";
import { sharedSamples } from "../audio/sharedSamples";
import { sceneAssetRefs } from "../game/story/sceneAssetRefs";
import { allNodes, type StoryFile, type StoryProblem } from "../game/story/storyParse";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { getSharedImages } from "../render/sharedImages";
import { getImageDrafts } from "./sharedImages";
import { getSoundDrafts } from "./soundDrafts";

const bundledSceneImages = ["nyito3-1", "nyito3-2", "nyito3-3"];
const bundledSceneSounds = [...SAMPLE_IDS, "grasshopper", "shovel"];

export function sceneAuthoringAssets(world: WorldId) {
  const ids = (entries: readonly { world: WorldId; id: string }[]) => entries.filter(entry => entry.world === world).map(entry => entry.id);
  return {
    published: {
      image: new Set([...bundledSceneImages, ...ids(getSharedImages())]),
      sound: new Set([...bundledSceneSounds, ...ids(sharedSamples())]),
    },
    drafts: { image: new Set(ids(getImageDrafts())), sound: new Set(ids(getSoundDrafts())) },
  };
}

export function sceneAssetProblems(file: StoryFile, assets: ReturnType<typeof sceneAuthoringAssets>): StoryProblem[] {
  return sceneAssetRefs(file).flatMap(({ kind, id, passage, line }) => {
    if (assets.published[kind].has(id)) return [];
    const key = assets.drafts[kind].has(id) ? "story.editor.assetDraft" : "story.editor.assetMissing";
    return [{ severity: "error", file: file.id, passage, line,
      message: t(key, { id, kind: t(kind === "image" ? "story.player.image" : "story.player.sound") }) }];
  });
}

export function scenePropTargets(file?: StoryFile) {
  return file ? Object.values(file.passages).flatMap(passage => allNodes(passage.nodes).flatMap(node => {
    if (node.k !== "cmd") return [];
    const { cmd } = node;
    return cmd.kind === "hide" || cmd.kind === "object" ? [cmd.target] : [];
  })) : [];
}
