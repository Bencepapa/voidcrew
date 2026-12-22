// The saves' tab of the settings windows: a save made now, and the ones there are, each to load, write over or delete.
import { useEffect, useState } from "react";
import { getLang, t, useLang } from "../../i18n";
import { usePlayActive } from "../../game/playMode";
import { canSaveNow, deleteSave, loadSave, saveNow, useSaveList } from "../../game/save/saveGame";
import type { SaveGame } from "../../game/save/saveFormat";
import type { WorldId } from "../../game/worlds";
import { searchAnchor } from "../../search/searchAnchor";
import "./saves.css";

const when = (at: number) => new Intl.DateTimeFormat(getLang(), { dateStyle: "medium", timeStyle: "short" }).format(at);
const played = (ms: number) => {
  const minutes = Math.floor(ms / 60_000);
  return t("save.played", { h: Math.floor(minutes / 60), m: String(minutes % 60).padStart(2, "0") });
};

type Doing = { id: string; what: "load" | "over" | "delete" };

/** `only`: the main menu's Save and Load pages show their own half. `begun`: false before a game is on (nothing to save). */
export function SettingsSaves({ world, only, begun = true }: { world: WorldId; only?: "save" | "load"; begun?: boolean }) {
  useLang();
  const saves = useSaveList().filter(save => save.world === world);
  const playing = usePlayActive() && begun;
  // the step asked about: the same button again does it
  const [asked, setAsked] = useState<Doing | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // (a door still opening as the window came up, say: looked at again)
  const [can, setCan] = useState(canSaveNow);
  useEffect(() => {
    const timer = setInterval(() => setCan(canSaveNow()), 500);
    return () => clearInterval(timer);
  }, []);

  const work = async (action: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setAsked(null);
    try {
      const result = await action();
      setNote(result === false ? { text: t("save.notNow"), bad: true } : done ? { text: done } : null);
    } catch (error) {
      console.warn("[saves]", error);
      setNote({ text: t("save.failed"), bad: true });
    }
    setBusy(false);
  };
  const act = (save: SaveGame, what: Doing["what"]) => {
    if (asked?.id !== save.id || asked.what !== what) return setAsked({ id: save.id, what });
    if (what === "load") void work(() => loadSave(save, playing ? world : null));
    else if (what === "over") void work(() => saveNow(save.id), t("save.saved"));
    else void work(() => deleteSave(save.id));
  };
  const button = (save: SaveGame, what: Doing["what"], disabled = false) => {
    const sure = asked?.id === save.id && asked.what === what;
    return (
      <button type="button" className="saves-button" data-sure={sure || undefined} disabled={busy || disabled} onClick={() => act(save, what)}>
        {t(sure ? `save.${what}Sure` : `save.${what}`)}
      </button>
    );
  };

  return (
    <div className="saves">
      {only !== "load" && <div className="saves-now">
        <button type="button" {...searchAnchor("playerSettings.saves.save")} className="saves-button" disabled={busy || !can}
          onClick={() => void work(() => saveNow(), t("save.saved"))}>{t("save.now")}</button>
        <span role="status" data-bad={note?.bad || undefined}>{note?.text ?? t(can ? "save.hint" : "save.notNow")}</span>
      </div>}
      {only === "load" && note && <p role="status">{note.text}</p>}
      {!saves.length && <p>{t("save.none")}</p>}
      <ul>
        {saves.map(save => (
          <li key={save.id}>
            <div>
              <strong>{save.mapName}</strong>
              <small>{save.kind === "auto" ? `${t("save.auto")} · ` : ""}{when(save.at)} · {played(save.run.now)}</small>
            </div>
            <div>
              {only !== "save" && button(save, "load")}
              {only !== "load" && save.kind === "manual" && button(save, "over", !can)}
              {button(save, "delete")}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
