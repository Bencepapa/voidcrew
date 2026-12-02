import type { StoryBundle } from "./storyParse";
import { newState, type StoryState } from "./state";

/** Reconcile the current declarations with a migrated save, retaining old values for revisions that return. */
export function withStoryDefaults(bundle: StoryBundle, saved?: StoryState): StoryState {
  const campaign = bundle.campaign ? bundle.files[bundle.campaign].vars : {};
  const globals = Object.fromEntries(bundle.order.filter(id => bundle.files[id].kind === "global")
    .map(id => [id, bundle.files[id].vars]));
  if (!saved) return newState(campaign, globals);
  const chapter = saved.chapter ? bundle.files[saved.chapter] : undefined;
  const mergedGlobals = { ...saved.globals };
  for (const [id, values] of Object.entries(globals)) mergedGlobals[id] = { ...values, ...saved.globals[id] };
  return {
    ...saved,
    campaign: { ...campaign, ...saved.campaign },
    chapterVars: { ...(chapter?.kind === "chapter" ? chapter.vars : {}), ...saved.chapterVars },
    globals: mergedGlobals,
  };
}
