import { useState } from "react";
import { parseRows, sequenceOf, SEQUENCE_ROLES, singleSequence, withSequence, type SequenceRole } from "../game/actorSequences";
import type { ActorSheetLayout } from "../game/actorSheets";
import { t } from "../i18n";

const field = "w-32 rounded border border-neutral-700 bg-neutral-900 px-2 py-1";
const text = (rows: number[]) => rows.map(row => row + 1).join(", ");

// One text field an animation: the sheet's rows in playing order, "2,1,3,1".
export function RowSequenceFields<T extends ActorSheetLayout>({ layout, onChange }: { layout: T; onChange: (layout: T) => void }) {
  const [bad, setBad] = useState<SequenceRole | null>(null);
  return <div className="space-y-1">
    <p className="text-neutral-400">{t("assetManager.npcSheet.sequenceHint", { rows: layout.rows })}</p>
    <div className="grid max-w-md grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1">
      {SEQUENCE_ROLES.map(role => {
        const saved = text(sequenceOf(layout, role));
        return <label key={role} className="contents">
          <span>{t(`assetManager.npcSheet.role.${role}`)}</span>
          <input key={saved} className={field + (bad === role ? " border-red-500" : "")} defaultValue={saved} aria-invalid={bad === role}
            onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
            onBlur={event => {
              const rows = parseRows(event.target.value, layout.rows);
              if (!rows || (singleSequence(role) && rows.length > 1) || (role === "idle" && !rows.length)) { setBad(role); return; }
              setBad(null);
              if (text(rows) !== saved) onChange(withSequence(layout, role, rows));
            }}/>
        </label>;
      })}
    </div>
    {bad && <p role="alert" className="text-red-300">{t("assetManager.npcSheet.invalid")}</p>}
  </div>;
}
