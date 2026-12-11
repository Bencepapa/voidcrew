import { useMemo, useState } from "react";
import { ITEM_TYPES } from "../game/items";
import { itemName } from "../game/itemRules";
import { assetInWorld } from "../game/worlds";
import type { ActorAttachmentFields as AttachmentFields } from "../game/actorAttachmentFields";
import type { ActorSocket } from "../game/actorAttachments";
import type { ActorSheetLayout } from "../game/actorSheets";
import type { WorldId } from "../game/worlds";
import { useLang } from "../i18n";
import { ActorAnchorGrid } from "./ActorAnchorGrid";
import { ActorAttachmentList } from "./ActorAttachmentList";
import { ActorAttachmentPreview } from "./ActorAttachmentPreview";
import { attachmentButton, attachmentField, attachmentLabel as label } from "./attachmentEditorLabels";
import type { AnchorCell } from "./actorAnchorEdits";
import { ActorMaskPainter } from "./ActorMaskPainter";
import { useActorMask } from "./useActorMask";

const standard = ["handR", "handL", "head"] as const;
const noSockets: ActorSocket[] = [];
const noAttachments: NonNullable<AttachmentFields["attachments"]> = [];

function isStandard(id: string): id is typeof standard[number] {
  return standard.some(value => value === id);
}

export function ActorAttachmentFields({ image, layout, offsets, world, worldHeight, actorScale = 1, value, disabled, onChange, maskUrl, onMask }: {
  image: HTMLImageElement | null;
  layout: ActorSheetLayout & { cellAspect: number };
  offsets: readonly (readonly [number, number])[];
  world: WorldId;
  worldHeight: number;
  actorScale?: number;
  value: AttachmentFields;
  disabled?: boolean;
  onChange?: (patch: AttachmentFields) => void;
  // the cover mask (see actorMask.ts); painted when it can be saved
  maskUrl?: string | null;
  onMask?: (mask: Blob | null) => void;
}) {
  useLang();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string>("handR");
  const [frame, setFrame] = useState<AnchorCell>({ row: layout.idleRow, col: 0 });
  const [newName, setNewName] = useState("");
  const { sockets = noSockets, attachments = noAttachments } = value;
  const custom = sockets.find(socket => !isStandard(socket.id));
  const socketIds: readonly string[] = custom ? [...standard, custom.id] : standard;
  const socketId = socketIds.includes(selected) ? selected : "handR";
  const socket = sockets.find(row => row.id === socketId) ?? { id: socketId, cols: [] };
  const cell = useMemo(() => ({
    row: Math.min(frame.row, layout.rows - 1), col: Math.min(frame.col, layout.cols - 1),
  }), [frame, layout.rows, layout.cols]);
  const alignment = useMemo(() => ({
    cell: [image ? image.width / layout.cols : 1, image ? image.height / layout.rows : 1] as const, offsets,
  }), [image, layout.cols, layout.rows, offsets]);
  const write = !disabled && onChange ? onChange : undefined;
  const mask = useActorMask(open ? image : null, maskUrl);
  // the fitting booth: items tried on at the grip points, never saved
  const [tryOn, setTryOn] = useState<Record<string, string>>({});
  const items = useMemo(() => Object.keys(ITEM_TYPES).filter(id => assetInWorld(id, world))
    .sort((a, b) => itemName(a).localeCompare(itemName(b))), [world, open]);
  const fitted = useMemo(() => [
    ...attachments.filter(att => !tryOn[att.socket]),
    ...standard.flatMap(id => tryOn[id] ? [{ id: "try-" + id, socket: id, item: tryOn[id] }] : []),
  ], [attachments, tryOn]);
  const name = newName.trim();
  const socketName = (id: string) => isStandard(id) ? label(id) : id;

  function setSocket(next: ActorSocket) {
    write?.({ sockets: sockets.some(row => row.id === next.id)
      ? sockets.map(row => row.id === next.id ? next : row) : [...sockets, next] });
  }

  function addSocket() {
    if (!write || custom || !name || isStandard(name)) return;
    setSocket({ id: name, cols: [] });
    setSelected(name);
    setNewName("");
  }

  return <details className="min-w-0 rounded border border-neutral-700 bg-neutral-900/70 p-3" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">{label("title")}</summary>
    {open && <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label>{label("socket")} <select className={attachmentField} value={socketId} onChange={event => setSelected(event.target.value)}>
          {socketIds.map(id => <option key={id} value={id}>{socketName(id)}</option>)}
        </select></label>
        {!custom && write && <div className="flex flex-wrap items-end gap-2">
          <label>{label("customSocket")} <input maxLength={60} className={attachmentField} value={newName}
            onChange={event => setNewName(event.target.value)} onKeyDown={event => {
              if (event.key === "Enter") { event.preventDefault(); addSocket(); }
            }}/></label>
          <button type="button" className={attachmentButton} disabled={!name || isStandard(name)} onClick={addSocket}>{label("addSocket")}</button>
        </div>}
      </div>
      {image && <ActorAnchorGrid image={image} layout={layout} alignment={alignment} cell={cell} onCell={setFrame}
        socket={socket} onChange={write ? setSocket : undefined}/>}
      <fieldset className="flex flex-wrap items-center gap-3 rounded border border-neutral-700 p-2">
        <legend className="px-1 font-semibold">{label("tryOn")}</legend>
        {standard.map(id => <label key={id}>{socketName(id)} <select className={attachmentField} value={tryOn[id] ?? ""}
          onChange={event => setTryOn({ ...tryOn, [id]: event.target.value })}>
          <option value="">—</option>
          {items.map(item => <option key={item} value={item}>{itemName(item)}</option>)}
        </select></label>)}
        <span className="text-neutral-400">{label("tryOnHint")}</span>
      </fieldset>
      {image && mask && <ActorMaskPainter image={image} layout={layout} alignment={alignment} cell={cell} onCell={setFrame}
        sockets={sockets} attachments={fitted} worldHeight={worldHeight} actorScale={actorScale} mask={mask}
        onMask={!disabled && onMask ? onMask : undefined}/>}
      <div className="grid min-w-0 gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 19rem), 1fr))" }}>
        <ActorAttachmentList attachments={attachments} world={world} selectedSocket={socketId} socketIds={socketIds}
          socketName={socketName} onChange={write ? next => write({ attachments: next }) : undefined}/>
        {image && <ActorAttachmentPreview image={image} layout={layout} alignment={alignment} cell={cell} sockets={sockets}
          attachments={fitted} mask={mask} worldHeight={worldHeight} actorScale={actorScale}/>}
      </div>
    </div>}
  </details>;
}
