// At the start of a page: the last save, to go on from there. Gone once the party has set off, or it is waved away.
import { useEffect, useState } from "react";
import { t } from "../i18n";
import { earlierSaveOf, loadSave, startedFromSave, useSaveList } from "../game/save/saveGame";
import { usePlayActive } from "../game/playMode";
import type { WorldId } from "../game/worlds";
import "./settings/saves.css";

export function ContinuePrompt({ world, at }: { world: WorldId; at: string }) {
  const [first] = useState(at);
  const [gone, setGone] = useState(startedFromSave);
  useEffect(() => { if (at !== first) setGone(true); }, [at, first]);
  const last = earlierSaveOf(useSaveList(), world);
  // (looking round with the editor at hand is no start of a play)
  if (!usePlayActive() || gone || !last) return null;
  return (
    <div className="save-continue pointer-events-auto" onPointerDown={event => event.stopPropagation()} onPointerUp={event => event.stopPropagation()}>
      <span>{t("save.continueFrom", { map: last.mapName })}</span>
      <button type="button" className="saves-button" onClick={() => void loadSave(last, null)}>{t("save.continue")}</button>
      <button type="button" className="saves-button" onClick={() => setGone(true)}>{t("save.stay")}</button>
    </div>
  );
}
