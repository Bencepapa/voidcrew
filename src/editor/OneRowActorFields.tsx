import { t } from "../i18n";
import { ONE_ROW_ROLES, ONE_ROW_VIEWS, oneRowPreset, type OneRowActor } from "../game/oneRowActor";

export function OneRowActorFields({ layout, cols, image, onChange }: {
  layout?: OneRowActor;
  cols: number;
  image: HTMLImageElement | null;
  onChange: (layout: OneRowActor | undefined) => void;
}) {
  return <section className="space-y-2">
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={!!layout} onChange={event => onChange(event.target.checked ? oneRowPreset(cols) : undefined)} />
      {t("assetManager.npcSheet.oneRow")}
    </label>
    {layout && <>
      <p>{t("assetManager.npcSheet.oneRowHint", { max: cols })}</p>
      <div className="flex flex-wrap gap-3">
        {ONE_ROW_VIEWS.map(view => <fieldset key={view} className="space-y-1">
          <legend>{t(`assetManager.npcSheet.oneRow.${view}`)}</legend>
          {ONE_ROW_ROLES.map(role => {
            const frames = layout[view][role] ?? [];
            const value = frames.map(col => col + 1).join(", ");
            return <label key={role} className="flex items-center gap-2">
              <span className="flex-1">{t(`assetManager.npcSheet.oneRow.${role}`)}</span>
              <input key={value} type="text" defaultValue={value} className="w-24 rounded bg-neutral-900 px-1"
                onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
                onBlur={event => {
                  const raw = event.currentTarget.value.trim();
                  const columns = raw ? raw.split(/[\s,]+/).map(Number) : [];
                  if (columns.length > 32 || columns.some(col => !Number.isInteger(col) || col < 1 || col > cols)) {
                    event.currentTarget.value = value;
                    return;
                  }
                  onChange({ ...layout, [view]: { ...layout[view], [role]: columns.map(col => col - 1) } });
                }} />
              {image && frames[0] !== undefined && <span aria-hidden="true" className="inline-block h-9 w-9 shrink-0"
                style={{ backgroundImage: `url("${image.src}")`, backgroundSize: `${cols * 100}% 100%`,
                  backgroundPositionX: `${cols > 1 ? frames[0] * 100 / (cols - 1) : 0}%` }} />}
            </label>;
          })}
        </fieldset>)}
      </div>
    </>}
  </section>;
}
