// Publishing a local dialogue or shop draft: one path for their own panels and for the unpublished changes list.
// The draft is removed once it is published, so that it stops counting as a change.
import { commonBaseline, commonRepoBuiltin, repoDialogues, repoShops } from "../game/commonRepo";
import { knownCrew } from "../game/party";
import { storyItemWarnings, storyRevisionWarnings } from "../game/story/storyAuthorChecks";
import { buildStoryFromSources } from "../game/story/storyBundle";
import type { StoryProblem } from "../game/story/storyParse";
import { isStoryTwee, mergeStorySources } from "../game/story/storySources";
import { t } from "../i18n";
import { getStorySources, repoStorySource, storyBaseSources } from "../story/load";
import { confirmCommonBuiltin } from "./commonBuiltinDraft";
import { deleteDialogueDraft, dialogueDraftKey, getDialogueDrafts, type DialogueDraft } from "./dialogueDrafts";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import { getSharedDialogueSources, getSharedShop, publishDialogue, publishShop } from "./sharedCommon";
import { deleteShopDraft, getShopDrafts } from "./shopDrafts";
import { shopFromDraft, type ShopDraft } from "./shopEdit";
import { storyMapItems } from "./storyMapItems";
import { storyProblemLine } from "./StoryProblems";
import { sceneAssetProblems, sceneAuthoringAssets } from "./sceneAuthoringAssets";

function requireStore() {
  if (!sharedConfigured) throw new Error(t("assetManager.sharedNotConfigured"));
  if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
}

/** The revision published, or undefined when the person said no. */
export async function publishDialogueDraft(draft: DialogueDraft, onProblems?: (problems: StoryProblem[]) => void) {
  requireStore();
  const kind = draft.world ? "story" : "dialogue";
  const builtin = commonRepoBuiltin(kind, draft.id, draft.world);
  const repoEntry = commonBaseline(kind, draft.id, draft.world)?.entry;
  if (builtin && !!draft.world !== isStoryTwee(draft.twee)) throw new Error(t("dialogue.builtinDialect"));
  if (builtin && !await confirmCommonBuiltin(draft.name, draft, repoEntry)) return;
  let blocked = false;
  const { world } = draft;
  const rev = await publishDialogue(draft.id, draft.name, draft.twee, world ? {
    world,
    check(shared, previous) {
      const base = storyBaseSources(world, shared);
      const files = getDialogueDrafts().filter(file => file.world === world);
      const built = buildStoryFromSources(mergeStorySources(base, files, [draft]), { crew: knownCrew(world) });
      const prior = previous ?? repoStorySource(world, draft.id);
      const warnings = prior ? storyRevisionWarnings({ ...prior, id: draft.id }, draft.twee) : [];
      const file = built.bundle.files[draft.id];
      const sceneProblems = file ? sceneAssetProblems(file, sceneAuthoringAssets(world)) : [];
      const problems = [...built.problems, ...storyItemWarnings(built.bundle, storyMapItems(world)), ...warnings, ...sceneProblems];
      onProblems?.(problems);
      if (problems.some(problem => problem.severity === "error")) { blocked = true; return false; }
      const needsDrafts = buildStoryFromSources(mergeStorySources(base, [draft]), { crew: knownCrew(world) }).problems.some(problem => problem.severity === "error");
      const messages = problems.filter(problem => problem.file === draft.id).map(storyProblemLine);
      if (needsDrafts) messages.unshift(t("story.publishDependencies"));
      return messages.length === 0 || window.confirm(`${t("story.confirmPublish")}\n\n${messages.join("\n")}`);
    },
  } : undefined);
  if (blocked) throw new Error(t("story.publishBlocked"));
  if (rev === undefined) return;
  // (an edit made while it was being published stays)
  const latest = getDialogueDrafts().find(file => dialogueDraftKey(file.id, file.world) === dialogueDraftKey(draft.id, draft.world));
  if (latest && latest.twee === draft.twee) await deleteDialogueDraft(draft.id, draft.world);
  return rev;
}

export async function publishShopDraft(draft: ShopDraft) {
  requireStore();
  const builtin = commonRepoBuiltin("shop", draft.id);
  if (builtin && !await confirmCommonBuiltin(draft.name, draft, commonBaseline("shop", draft.id)?.entry)) return;
  const rev = await publishShop(shopFromDraft(draft));
  if (getShopDrafts().find(row => row.id === draft.id) === draft) await deleteShopDraft(draft.id);
  return rev;
}

// key order aside, are two values the same
export const stableJson = (value: unknown) => JSON.stringify(value, (_key, item) =>
  item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const sameText = (a: string, b: string) => a.replace(/\r\n/g, "\n").trimEnd() === b.replace(/\r\n/g, "\n").trimEnd();

// a draft that says what is already published: nothing to publish (a "restore the original" draft is never one)
export function dialogueUnchanged(draft: DialogueDraft) {
  if (draft.builtin?.restore) return false;
  const published = draft.world
    ? getStorySources(draft.world).published.find(source => source.id === draft.id)?.twee ?? repoStorySource(draft.world, draft.id)?.twee
    : getSharedDialogueSources().find(source => source.id === draft.id)?.twee ?? repoDialogues.get(draft.id);
  return published !== undefined && sameText(published, draft.twee);
}
export function shopUnchanged(draft: ShopDraft) {
  const published = getSharedShop(draft.id) ?? repoShops.get(draft.id);
  return !!published && stableJson(published) === stableJson(shopFromDraft(draft));
}
