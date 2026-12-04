import { useEffect, useState } from "react";
import { ACTOR_TYPES } from "../game/actors";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { useBuiltinDefinitions } from "./BuiltinDefinitionActions";
import { builtinActorDraft, loadBuiltinDefinitionDrafts, newBuiltinActorDraft, saveBuiltinDefinitionDraft } from "./builtinDefinitionState";
import { NpcSizeField } from "./NpcSizeField";
import { setActorDraftHeight, type ActorDraft } from "./sharedActors";
import { loadBuiltinAssets } from "./sharedBuiltinIndex";
import { errorText } from "./TexturePanel";

// The selected NPC's size in the Asset Manager's side panel; a change makes (or edits) the NPC's draft.
export function NpcSizePanel({ id, world, builtin, draft, onError }: {
  id: string; world: WorldId; builtin: boolean; draft?: ActorDraft; onError: (message: string) => void;
}) {
  useBuiltinDefinitions();
  const [ready, setReady] = useState(!builtin);
  useEffect(() => {
    if (builtin) void Promise.allSettled([loadBuiltinAssets(), loadBuiltinDefinitionDrafts()]).then(() => setReady(true));
  }, [builtin]);
  if (!ready) return null;
  const builtinDraft = builtin ? builtinActorDraft(id) : undefined;
  const height = builtin ? (builtinDraft ?? newBuiltinActorDraft(id)).appearance.height : draft?.worldHeight ?? ACTOR_TYPES[id]?.height;
  if (height === undefined) return null;
  const save = (next: number) => {
    const current = builtin ? builtinActorDraft(id) ?? newBuiltinActorDraft(id) : undefined;
    void (current
      ? saveBuiltinDefinitionDraft({ ...current, appearance: { ...current.appearance, height: next } })
      : setActorDraftHeight(id, world, next)
    ).catch(reason => onError(errorText(reason)));
  };
  return <div className="space-y-1 rounded border border-neutral-800 p-2 text-xs">
    <NpcSizeField value={height} disabled={builtinDraft?.restore} onChange={save}/>
    <p className="text-neutral-400">{t(builtin ? "assetManager.npcSize.builtinDraft" : "assetManager.npcSize.shared")}</p>
  </div>;
}
