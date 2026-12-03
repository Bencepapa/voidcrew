import { useEffect, useState } from "react";
import { ACTOR_TYPES } from "../game/actors";
import { t, useLang } from "../i18n";
import { BuiltinActorFields } from "./BuiltinActorFields";
import { isBuiltinActor, loadBuiltinDefinitionDrafts } from "./builtinDefinitionState";
import { loadBuiltinAssets } from "./sharedBuiltinIndex";
import { PublishSlotContext } from "./publishSlot";

export function ActorEditor({ initialActor, onBack }: { initialActor?: string; onBack?: () => void } = {}) {
  useLang();
  const ids = Object.keys(ACTOR_TYPES).filter(isBuiltinActor);
  const [id, select] = useState(() => {
    const requested = initialActor ?? new URLSearchParams(location.search).get("actor");
    return requested && ids.includes(requested) ? requested : ids[0];
  });
  const [ready, setReady] = useState(false);
  const [publishSlot, setPublishSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    void Promise.allSettled([loadBuiltinAssets(), loadBuiltinDefinitionDrafts()]).then(() => setReady(true));
  }, []);
  return <div className="min-h-0 space-y-3 overflow-auto bg-neutral-950 px-4 pb-4 text-xs text-neutral-300">
    <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 bg-neutral-950 py-3">
      {onBack && <button type="button" onClick={onBack}>{t("assetManager.npcSheet.back")}</button>}
      <label>{t("editorShell.actorEditor.title")}{" "}
        <select className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1" value={id} onChange={event => select(event.target.value)}>
          {ids.map(actor => <option key={actor}>{actor}</option>)}
        </select>
      </label>
      <div ref={setPublishSlot} className="publish-slot ml-auto flex gap-2"/>
    </header>
    <PublishSlotContext.Provider value={publishSlot}>{ready && id && <BuiltinActorFields key={id} id={id}/>}</PublishSlotContext.Provider>
  </div>;
}
