import { useState, type FormEvent } from "react";
import { sceneLineKind } from "../game/story/sceneSourceLines";
import type { StoryTimelineEdit } from "../game/story/storyTimelineSource";
import type { timelineBeatLocation } from "../game/story/timelineBeatLocation";
import type { TweePassage } from "../game/story/storyTweeSource";
import { t } from "../i18n";

const field = "min-w-0 rounded border border-neutral-700 bg-neutral-900 px-2 py-1";
const button = "rounded border border-neutral-700 px-2 py-1 hover:bg-neutral-800";

export function SceneTimelineEditFields({ passage, line, location, duration, onEdit }: {
  passage: TweePassage;
  line?: number;
  location: ReturnType<typeof timelineBeatLocation>;
  duration?: number;
  onEdit: (edit: StoryTimelineEdit) => void;
}) {
  const [error, setError] = useState(false);

  function apply(edit: StoryTimelineEdit) {
    try {
      onEdit(edit);
      setError(false);
    } catch (reason) {
      if (!(reason instanceof RangeError)) throw reason;
      setError(true);
    }
  }

  function insert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const command = String(data.get("command")).trim();
    const kind = sceneLineKind(command)?.kind;
    if (!kind || kind === "wait" || /[\[\]]/.test(command)) { setError(true); return; }
    apply({ kind: "insert", passage: passage.name, atMs: Math.round(Number(data.get("seconds")) * 1000), line: command });
  }

  return <section className="grid gap-2">
    {location && <form className="grid gap-1" key={`${line}:${location.atMs}`} onSubmit={event => {
      event.preventDefault();
      const seconds = Number(new FormData(event.currentTarget).get("seconds"));
      apply({ kind: "move", passage: passage.name, ...location, atMs: Math.round(seconds * 1000) });
    }}>
      <label className="grid gap-1">{t("story.editor.timelineTime")}
        <input className={field} name="seconds" type="number" min={0} step="0.001" required defaultValue={location.atMs / 1000}/>
      </label>
      <div className="flex flex-wrap gap-1">
        <button className={button} type="submit">{t("story.editor.timelineMove")}</button>
        <button className={button} type="button" onClick={() => apply({ kind: "delete", passage: passage.name, ...location })}>{t("story.editor.timelineDelete")}</button>
      </div>
    </form>}
    {location && duration !== undefined && <form className="grid gap-1" key={`duration:${line}:${duration}`} onSubmit={event => {
      event.preventDefault();
      const seconds = Number(new FormData(event.currentTarget).get("duration"));
      apply({ kind: "duration", passage: passage.name, ...location, durationMs: Math.round(seconds * 1000) });
    }}>
      <label className="grid gap-1">{t("story.editor.timelineDuration")}
        <input className={field} name="duration" type="number" min={0} step="0.001" required defaultValue={duration / 1000}/>
      </label>
      <button className={button} type="submit">{t("story.editor.timelineResize")}</button>
    </form>}
    <details>
      <summary className="cursor-pointer">{t("story.editor.timelineInsert")}</summary>
      <form className="mt-1 grid gap-1" onSubmit={insert}>
        <label className="grid gap-1">{t("story.editor.timelineTime")}
          <input className={field} name="seconds" type="number" min={0} step="0.001" required defaultValue={0}/>
        </label>
        <label className="grid gap-1">{t("story.editor.timelineLine")}
          <input className={field} name="command" placeholder="@clear" required/>
        </label>
        <button className={button} type="submit">{t("story.editor.timelineInsert")}</button>
      </form>
    </details>
    {error && <p role="alert" className="text-red-300">{t("story.editor.timelineError")}</p>}
  </section>;
}
