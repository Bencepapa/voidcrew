import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { t, type Key } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";
import { DIALOG_BUTTON, DIALOG_INPUT, DIALOG_PRIMARY } from "./Dialog";
import { groupMapManagerRows, type MapManagerRow } from "./mapManagerRows";

type Rename = (row: MapManagerRow, place: string, name: string) => Promise<boolean>;
type RowAction = { disabled?: Key; run: () => void };

export function MapManagerList({ rows, filter, places, deleted, actionFor, onOpen, onRename }: {
  rows: MapManagerRow[];
  filter: string;
  places: string[];
  deleted: boolean;
  actionFor: (row: MapManagerRow) => RowAction | undefined;
  onOpen: (row: MapManagerRow) => void;
  onRename: Rename;
}) {
  const [renaming, setRenaming] = useState<string>();
  const [groups, setGroups] = useState<Record<string, boolean>>({});
  const visible = groupMapManagerRows(rows, filter);

  if (!visible.length) return <p className="py-2 text-neutral-300">{t(deleted && !filter.trim() ? "mapManager.noDeletedMaps" : "mapManager.noMaps")}</p>;
  return <div className="space-y-1">
    {visible.map(([place, group]) => {
      const open = !!filter.trim() || (groups[place] ?? (deleted || group.some(row => row.active)));
      return <details key={place} open={open} className="rounded border border-neutral-700"
        onToggle={e => {
          const next = e.currentTarget.open;
          if (next !== open) setGroups(current => ({ ...current, [place]: next }));
        }}>
        <summary {...searchAnchor("mapManager.group")} className="cursor-pointer select-none px-2 py-1 font-semibold text-neutral-200">
          {place} <span className="text-neutral-400">({group.length})</span>
        </summary>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-xs">
            <thead className="text-neutral-400">
              <tr>
                <th scope="col" className="px-2 py-1">{t("mapManager.part")}</th>
                <th scope="col" className="px-2 py-1">{t("mapManager.source")}</th>
                <th scope="col" className="px-2 py-1">{t("mapManager.revision")}</th>
                <th scope="col" className="px-2 py-1">{t("mapManager.author")}</th>
                <th scope="col" className="px-2 py-1">{t("mapManager.date")}</th>
                <th scope="col"><span className="sr-only">{t("mapManager.actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {group.map(row => <MapManagerListRow key={row.key} row={row} places={places} editing={renaming === row.key}
                deleted={deleted} action={actionFor(row)}
                onOpen={() => onOpen(row)} onEdit={() => { setGroups(current => ({ ...current, [place]: true })); setRenaming(row.key); }}
                onClose={() => setRenaming(undefined)} onRename={onRename} />)}
            </tbody>
          </table>
        </div>
      </details>;
    })}
  </div>;
}

function MapManagerListRow({ row, editing, places, deleted, action, onOpen, onEdit, onClose, onRename }: {
  row: MapManagerRow;
  editing: boolean;
  places: string[];
  deleted: boolean;
  action?: RowAction;
  onOpen: () => void;
  onEdit: () => void;
  onClose: () => void;
  onRename: Rename;
}) {
  const date = row.head?.saved_at;
  return <>
    <tr className={`border-t border-neutral-800 hover:bg-neutral-800 ${row.active ? "bg-amber-400/10 text-amber-100" : ""}`}
      onClick={deleted ? undefined : onOpen}>
      <th scope="row" className="px-2 py-1">
        {deleted ? row.name
          : <button {...searchAnchor("mapManager.openRow")} type="button" className="text-left hover:underline" aria-current={row.active || undefined}
            onClick={e => { e.stopPropagation(); onOpen(); }}>{row.name}</button>}
        {row.newer && <span className="ml-2 inline-block rounded bg-amber-400/20 px-1 text-[10px] text-amber-200">
          {t("mapManager.newer", { n: row.newer })}
        </span>}
      </th>
      <td className="px-2 py-1">{t(`mapManager.source.${row.source}`)}{row.dirty && row.source !== "local" && " •"}</td>
      <td className="px-2 py-1">{row.revision || "—"}</td>
      <td className="px-2 py-1">{row.head?.saved_by ?? "—"}</td>
      <td className="whitespace-nowrap px-2 py-1">{date ? new Date(date).toLocaleString() : "—"}</td>
      <td className="space-x-1 whitespace-nowrap px-2 py-1">
        {!deleted && <button {...searchAnchor("mapManager.rename")} type="button" className={`${DIALOG_BUTTON} !px-2`} aria-expanded={editing}
          title={t("mapDialog.rename")} aria-label={t("mapManager.renameRow", { name: row.name })}
          onClick={e => { e.stopPropagation(); onEdit(); }}><Pencil size={14} aria-hidden="true" /></button>}
        {action && (deleted
          ? <button {...searchAnchor("mapManager.restore")} type="button" className={`${DIALOG_BUTTON} !px-2`} disabled={!!action.disabled}
            title={t(action.disabled ?? "mapManager.restore")} aria-label={t("mapManager.restoreRow", { name: row.name })}
            onClick={action.run}><RotateCcw size={14} aria-hidden="true" /></button>
          : <button {...searchAnchor("mapManager.delete")} type="button" className={`${DIALOG_BUTTON} !px-2`} disabled={!!action.disabled}
            title={t(action.disabled ?? "mapManager.delete")} aria-label={t("mapManager.deleteRow", { name: row.name })}
            onClick={e => { e.stopPropagation(); action.run(); }}><Trash2 size={14} aria-hidden="true" /></button>)}
      </td>
    </tr>
    {!deleted && editing && <tr><td colSpan={6} className="border-t border-neutral-700 px-2 py-2">
      <RenameMapRow row={row} places={places} onClose={onClose} onRename={onRename} />
    </td></tr>}
  </>;
}

function RenameMapRow({ row, places, onClose, onRename }: {
  row: MapManagerRow;
  places: string[];
  onClose: () => void;
  onRename: Rename;
}) {
  const [place, setPlace] = useState(row.place);
  const [name, setName] = useState(row.name);
  const list = useId();
  const canRename = !!place.trim() && !!name.trim() && (place.trim() !== row.place || name.trim() !== row.name);
  return <form className="flex flex-wrap items-end gap-2" onSubmit={async e => {
    e.preventDefault();
    if (canRename && await onRename(row, place.trim(), name.trim())) onClose();
  }}>
    <label className="min-w-32 flex-1">{t("mapDialog.place")}
      <input {...searchAnchor("mapManager.renamePlace")} className={DIALOG_INPUT} list={list} value={place}
        onChange={e => setPlace(e.target.value)} />
    </label>
    <datalist id={list}>{places.map(option => <option key={option} value={option} />)}</datalist>
    <label className="min-w-32 flex-1">{t("mapDialog.name")}
      <input {...searchAnchor("mapManager.renameName")} className={DIALOG_INPUT} value={name} onChange={e => setName(e.target.value)} />
    </label>
    <button {...searchAnchor("mapManager.renameCancel")} type="button" className={DIALOG_BUTTON} onClick={onClose}>{t("dialog.cancel")}</button>
    <button {...searchAnchor("mapManager.renameSubmit")} type="submit" className={DIALOG_PRIMARY} disabled={!canRename}>{t("mapDialog.rename")}</button>
  </form>;
}
