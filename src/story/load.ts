import { repoStories, usesWorldStory, worldStoryFiles } from "../game/commonRepo";
import { assetIsRetired, subscribeAssetRetirements } from "../editor/assetRetirements";
import { useSyncExternalStore } from "react";
import { getDialogueDrafts, subscribeDialogueDrafts } from "../editor/dialogueDrafts";
import { buildStoryFromSources, storySources, type BuiltStory, type StorySource } from "../game/story/storyBundle";
import { isStoryTwee, mergeStorySources } from "../game/story/storySources";
import { knownCrew } from "../game/party";
import type { WorldId } from "../game/worlds";
import { isTestStoryFile, testStoryOn } from "./tesztsztori-switch";

const bundled = [...repoStories].map(([id, twee]) => ({ id, twee }));
const packaged = (world: WorldId) => storySources(worldStoryFiles(world))
  .filter(({ id }) => usesWorldStory(world, id) && !assetIsRetired({ kind: "story", world, id }));
const published = new Map<WorldId, readonly PublishedStorySource[]>();
const snapshots = new Map<WorldId, StorySources>();
const compiled = new Map<WorldId, Pick<StorySources, "sources" | "built">>();
const listeners = new Set<() => void>();
let includeTest: boolean | undefined;

export interface PublishedStorySource extends StorySource { name?: string; rev?: number }
interface StorySources {
  published: readonly PublishedStorySource[];
  sources: readonly StorySource[];
  built: BuiltStory | null;
}

export function storyBaseSources(world: WorldId, shared: readonly StorySource[]) {
  includeTest ??= testStoryOn();
  return mergeStorySources(bundled.filter(s => !isTestStoryFile(s.id) || includeTest), packaged(world), shared);
}

export function repoStorySource(world: WorldId, id: string) {
  const twee = packaged(world).find(source => source.id === id)?.twee ?? repoStories.get(id);
  return twee === undefined ? undefined : { id, twee };
}

export function getStorySources(world: WorldId): StorySources {
  const cached = snapshots.get(world);
  if (cached) return cached;
  const shared = (published.get(world) ?? []).filter(({ id }) => !assetIsRetired({ kind: "story", world, id }));
  const sources = mergeStorySources(storyBaseSources(world, shared),
    getDialogueDrafts().filter(d => d.world === world && isStoryTwee(d.twee)));
  const publishedFiles = new Map<string, PublishedStorySource>(packaged(world).map(s => [s.id, s]));
  for (const source of shared) publishedFiles.set(source.id, source);
  const prior = compiled.get(world);
  const same = prior && sources.length === prior.sources.length &&
    sources.every((s, i) => s.id === prior.sources[i].id && s.twee === prior.sources[i].twee);
  const built = same ? prior.built : sources.length ? buildStoryFromSources(sources, { crew: knownCrew(world) }) : null;
  const snapshot = { published: [...publishedFiles.values()], sources, built };
  compiled.set(world, { sources, built });
  snapshots.set(world, snapshot);
  return snapshot;
}

export function subscribeStorySources(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function invalidate(world?: WorldId) {
  if (world) snapshots.delete(world);
  else snapshots.clear();
  for (const listener of listeners) listener();
}

subscribeAssetRetirements(() => invalidate());

let storyDrafts = getDialogueDrafts().filter(d => d.world);
subscribeDialogueDrafts(() => {
  const next = getDialogueDrafts().filter(d => d.world);
  if (next.length === storyDrafts.length && next.every((draft, i) => draft === storyDrafts[i])) return;
  storyDrafts = next;
  invalidate();
});

export function setPublishedStorySources(world: WorldId, sources: readonly PublishedStorySource[]) {
  published.set(world, sources);
  invalidate(world);
}

export function recordPublishedStorySource(world: WorldId, source: PublishedStorySource) {
  const previous = published.get(world) ?? [];
  setPublishedStorySources(world, [...previous.filter(s => s.id !== source.id), source]);
}

export function useStorySources(world: WorldId) {
  return useSyncExternalStore(subscribeStorySources, () => getStorySources(world));
}
