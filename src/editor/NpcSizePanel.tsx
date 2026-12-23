import { useEffect, useState } from "react";
import { ACTOR_TYPES } from "../game/actors";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { useBuiltinDefinitions } from "./BuiltinDefinitionActions";
import { builtinActorDraft, builtinActorRepo, loadBuiltinDefinitionDrafts, newBuiltinActorDraft, saveBuiltinDefinitionDraft } from "./builtinDefinitionState";
import { NpcElevationField, NpcSizeField } from "./NpcSizeField";
import { publishedActorStats, setActorDraftFields, sharedBaseType, type ActorDraft } from "./sharedActors";
import { ActorStatsFields } from "./ActorStatsFields";
import type { ActorStats } from "../game/actorStats";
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
  const appearance = builtin ? (builtinDraft ?? newBuiltinActorDraft(id)).appearance : undefined;
  const type = ACTOR_TYPES[id];
  const height = appearance ? appearance.height : draft?.worldHeight ?? type?.height;
  if (height === undefined) return null;
  // (a built-in appearance without them: as the code has it)
  const elevation = appearance ? appearance.elevation ?? builtinActorRepo(id).elevation ?? 0 : draft?.elevation ?? type?.elevation ?? 0;
  const neutral = appearance ? appearance.neutral ?? !!builtinActorRepo(id).neutral : draft?.neutral ?? !!type?.neutral;
  const wide = appearance ? appearance.wide ?? !!builtinActorRepo(id).wide : draft?.wide ?? !!type?.wide;
  const ambient = appearance ? appearance.ambient ?? !!builtinActorRepo(id).ambient : draft?.ambient ?? !!type?.ambient;
  const stats = appearance ? appearance.stats : draft ? draft.stats : publishedActorStats(id);
  const save = (patch: { stats?: ActorStats; height?: number; elevation?: number; neutral?: boolean; wide?: boolean; ambient?: boolean }) => {
    const current = builtin ? builtinActorDraft(id) ?? newBuiltinActorDraft(id) : undefined;
    const { height: worldHeight, ...rest } = patch;
    void (current
      ? saveBuiltinDefinitionDraft({ ...current, appearance: { ...current.appearance, ...patch } })
      : setActorDraftFields(id, world, worldHeight === undefined ? rest : { ...rest, worldHeight })
    ).catch(reason => onError(errorText(reason)));
  };
  return <div className="space-y-1 rounded border border-neutral-800 p-2 text-xs">
    <NpcSizeField value={height} disabled={builtinDraft?.restore} onChange={next => save({ height: next })}/>
    <NpcElevationField value={elevation} disabled={builtinDraft?.restore} onChange={next => save({ elevation: next })}/>
    <label className="flex items-center gap-2" title={t("assetManager.npcSheet.neutralHint")}>
      <input type="checkbox" checked={neutral} disabled={builtinDraft?.restore} onChange={e => save({ neutral: e.target.checked })}/>
      {t("assetManager.npcSheet.neutral")}
    </label>
    <label className="flex items-center gap-2" title={t("assetManager.npcSheet.wideHint")}>
      <input type="checkbox" checked={wide} disabled={builtinDraft?.restore} onChange={e => save({ wide: e.target.checked })}/>
      {t("assetManager.npcSheet.wide")}
    </label>
    <label className="flex items-center gap-2" title={t("assetManager.npcSheet.ambientHint")}>
      <input type="checkbox" checked={ambient} disabled={builtinDraft?.restore} onChange={e => save({ ambient: e.target.checked })}/>
      {t("assetManager.npcSheet.ambient")}
    </label>
    <ActorStatsFields key={id} id={id} value={stats} base={builtin ? builtinActorRepo(id) : sharedBaseType({ id, name: draft?.name ?? type?.name ?? "", neutral, ambient, stats })}
      flags={{ neutral, ambient }} disabled={builtinDraft?.restore} onChange={next => save({ stats: next })}/>
    <p className="text-neutral-400">{t(builtin ? "assetManager.npcSize.builtinDraft" : "assetManager.npcSize.shared")}</p>
  </div>;
}
