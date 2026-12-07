import { useRef, useState, type PointerEvent } from "react";
import { attachmentLocal, type PropAttachment } from "../game/propAttachments";
import { t } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";

type Anchor = PropAttachment["anchor"];
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const keys: Record<string, readonly [number, number]> = {
  ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

export function AttachmentAnchorPicker({ image, attachments, artUrl, activeId, disabled, onSelect, onChange }: {
  image?: string;
  attachments: readonly PropAttachment[];
  artUrl: (attachment: PropAttachment) => string | undefined;
  activeId?: string;
  disabled: boolean;
  onSelect: (id: string) => void;
  onChange: (id: string, anchor: Anchor) => void;
}) {
  const picture = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<{ image: string; ratio: number }>();
  const drag = useRef<{ id: string; pointer: number; x: number; y: number; anchor: Anchor } | null>(null);
  const ready = dimensions?.image === image && !!dimensions;
  if (!image || !attachments.length) return null;

  function point(event: PointerEvent): Anchor | undefined {
    const rect = picture.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    return { u: (event.clientX - rect.left) / rect.width, v: 1 - (event.clientY - rect.top) / rect.height };
  }

  function start(event: PointerEvent, id?: string, anchor?: Anchor) {
    if (disabled || !ready || !id || event.button !== 0 || drag.current) return;
    const cursor = point(event);
    if (!cursor) return;
    event.stopPropagation();
    onSelect(id);
    if (!anchor) onChange(id, { u: clamp(cursor.u), v: clamp(cursor.v) });
    drag.current = { id, pointer: event.pointerId, x: cursor.u, y: cursor.v, anchor: anchor ?? cursor };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    const current = drag.current;
    if (disabled || current?.pointer !== event.pointerId) return;
    const cursor = point(event);
    if (!cursor) return;
    const u = clamp(current.anchor.u + cursor.u - current.x);
    const v = clamp(current.anchor.v + cursor.v - current.y);
    onChange(current.id, { u, v });
  }

  return <div className="space-y-1">
    <p className="text-neutral-400">{t("assetManager.attachments.anchorHint")}</p>
    <div ref={picture} {...searchAnchor("assetManager.attachments.image")} style={{
      maxWidth: ready ? `${dimensions.ratio * 280}px` : undefined,
      background: "repeating-conic-gradient(#404040 0% 25%, #292929 0% 50%) 0 0 / 16px 16px",
    }} className={`relative mx-auto w-full touch-none select-none ${activeId && !disabled ? "cursor-crosshair" : ""}`}
      onPointerDown={event => start(event, activeId)}
      onPointerMove={move}
      onLostPointerCapture={event => { if (drag.current?.pointer === event.pointerId) drag.current = null; }}>
      <img key={image} src={image} alt={t("assetManager.attachments.parentImage")} draggable={false}
        className="pointer-events-none block w-full"
        onLoad={event => setDimensions({ image, ratio: event.currentTarget.naturalWidth / event.currentTarget.naturalHeight })}
        onError={() => setDimensions(undefined)}/>
      {ready && attachments.map((attachment, index) => {
        const { x, y } = attachmentLocal(attachment, 1, 1, { w: 1, h: 1 });
        const url = artUrl(attachment);
        const label = t("assetManager.attachments.anchorFor", { n: index + 1 });
        return <button type="button" key={attachment.id} disabled={disabled} aria-label={label} title={label}
          aria-pressed={activeId === attachment.id}
          className="absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded border border-neutral-200 bg-neutral-950/60 aria-pressed:z-10 aria-pressed:border-amber-400 enabled:cursor-grab"
          style={{ left: `${(x + .5) * 100}%`, top: `${(.5 - y) * 100}%` }}
          onPointerDown={event => start(event, attachment.id, attachment.anchor)}
          onKeyDown={event => {
            const direction = keys[event.key];
            if (disabled || !direction) return;
            event.preventDefault();
            event.stopPropagation();
            const step = event.shiftKey ? .05 : .01;
            onSelect(attachment.id);
            onChange(attachment.id, { u: clamp(attachment.anchor.u + direction[0] * step), v: clamp(attachment.anchor.v + direction[1] * step) });
          }}>
          {url && <img src={url} alt="" draggable={false} className="pointer-events-none absolute h-full w-full object-contain"
            style={{ transform: attachment.flipX ? "scaleX(-1)" : undefined }}/>}
          <span aria-hidden="true" className="pointer-events-none relative font-bold text-white [text-shadow:0_1px_3px_black]">+</span>
        </button>;
      })}
    </div>
  </div>;
}
