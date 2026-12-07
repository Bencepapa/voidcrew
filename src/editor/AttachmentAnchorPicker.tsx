import { useRef, useState, type PointerEvent } from "react";
import type { PropAttachment } from "../game/propAttachments";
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
  return <UVAnchorPicker image={image} activeId={activeId} disabled={disabled} onSelect={onSelect} onChange={onChange}
    hint={t("assetManager.attachments.anchorHint")} alt={t("assetManager.attachments.parentImage")}
    imageSearch markers={attachments.map((attachment, index) => ({
      id: attachment.id, anchor: attachment.anchor, flipX: attachment.flipX, url: artUrl(attachment),
      label: t("assetManager.attachments.anchorFor", { n: index + 1 }),
    }))}/>;
}

interface Marker {
  id: string;
  anchor: Anchor;
  label: string;
  url?: string;
  flipX?: boolean;
}

export function UVAnchorPicker({ image, markers, activeId, disabled, onSelect, onChange, hint, alt, imageSearch, area, commitOnRelease }: {
  image?: string;
  markers: readonly Marker[];
  activeId?: string;
  disabled: boolean;
  onSelect: (id: string) => void;
  onChange: (id: string, anchor: Anchor) => void;
  hint: string;
  alt: string;
  imageSearch?: boolean;
  area?: readonly [string, string];
  commitOnRelease?: boolean;
}) {
  const picture = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<{ image: string; ratio: number }>();
  const [preview, setPreview] = useState<{ id: string; anchor: Anchor }>();
  const drag = useRef<{ id: string; pointer: number; x: number; y: number; anchor: Anchor } | null>(null);
  const ready = dimensions?.image === image && !!dimensions;
  if (!image || !markers.length) return null;

  function update(id: string, anchor: Anchor) {
    if (commitOnRelease) setPreview({ id, anchor });
    else onChange(id, anchor);
  }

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
    if (!anchor) update(id, { u: clamp(cursor.u), v: clamp(cursor.v) });
    drag.current = { id, pointer: event.pointerId, x: cursor.u, y: cursor.v, anchor: anchor ?? cursor };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function dragAnchor(event: PointerEvent) {
    const current = drag.current;
    if (disabled || current?.pointer !== event.pointerId) return;
    const cursor = point(event);
    if (!cursor) return;
    const u = clamp(current.anchor.u + cursor.u - current.x);
    const v = clamp(current.anchor.v + cursor.v - current.y);
    return { id: current.id, anchor: { u, v } };
  }

  const visible = markers.map(marker => marker.id === preview?.id ? { ...marker, anchor: preview.anchor } : marker);
  const from = area && visible.find(marker => marker.id === area[0])?.anchor;
  const to = area && visible.find(marker => marker.id === area[1])?.anchor;
  return <div className="space-y-1">
    <p className="text-neutral-400">{hint}</p>
    <div ref={picture} {...(imageSearch ? searchAnchor("assetManager.attachments.image") : {})} style={{
      maxWidth: ready ? `${dimensions.ratio * 280}px` : undefined,
      background: "repeating-conic-gradient(#404040 0% 25%, #292929 0% 50%) 0 0 / 16px 16px",
    }} className={`relative mx-auto w-full touch-none select-none ${activeId && !disabled ? "cursor-crosshair" : ""}`}
      onPointerDown={event => start(event, activeId)}
      onPointerMove={event => {
        const next = dragAnchor(event);
        if (next) update(next.id, next.anchor);
      }}
      onPointerUp={event => {
        const next = commitOnRelease ? dragAnchor(event) : undefined;
        if (next) onChange(next.id, next.anchor);
      }}
      onLostPointerCapture={event => {
        if (drag.current?.pointer !== event.pointerId) return;
        drag.current = null;
        setPreview(undefined);
      }}>
      <img key={image} src={image} alt={alt} draggable={false}
        className="pointer-events-none block w-full"
        onLoad={event => setDimensions({ image, ratio: event.currentTarget.naturalWidth / event.currentTarget.naturalHeight })}
        onError={() => setDimensions(undefined)}/>
      {ready && from && to && <div aria-hidden="true" className="pointer-events-none absolute border border-amber-400 bg-amber-400/20"
        style={{ left: `${Math.min(from.u, to.u) * 100}%`, top: `${(1 - Math.max(from.v, to.v)) * 100}%`,
          width: `${Math.abs(from.u - to.u) * 100}%`, height: `${Math.abs(from.v - to.v) * 100}%` }}/>}
      {ready && visible.map(attachment => {
        const { anchor, url, label } = attachment;
        return <button type="button" key={attachment.id} disabled={disabled} aria-label={label} title={label}
          aria-pressed={activeId === attachment.id}
          className="absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded border border-neutral-200 bg-neutral-950/60 aria-pressed:z-10 aria-pressed:border-amber-400 enabled:cursor-grab"
          style={{ left: `${anchor.u * 100}%`, top: `${(1 - anchor.v) * 100}%` }}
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
