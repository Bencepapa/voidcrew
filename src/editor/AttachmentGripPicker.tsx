import { useEffect, useState } from "react";
import type { AttachmentGrip } from "../game/actorAttachments";
import { AnchorPointCanvas } from "./AnchorPointCanvas";
import { attachmentButton, attachmentLabel as label } from "./attachmentEditorLabels";
import { NumberField } from "./NumberField";

export function AttachmentGripPicker({ url, value, disabled, hint, onChange }: {
  url?: string;
  value?: AttachmentGrip;
  disabled?: boolean;
  hint?: string;
  onChange?: (grip?: AttachmentGrip) => void;
}) {
  const [loaded, setLoaded] = useState<{ url: string; image: HTMLImageElement }>();
  const [failed, setFailed] = useState<string>();
  useEffect(() => {
    if (!url) return;
    const image = new Image();
    image.onload = () => setLoaded({ url, image });
    image.onerror = () => setFailed(url);
    setFailed(undefined);
    image.src = url;
    return () => { image.onload = null; image.onerror = null; };
  }, [url]);
  const image = loaded?.url === url ? loaded?.image : undefined;
  const scale = image ? Math.min(210 / image.width, 180 / image.height) : 1;
  const width = Math.max(1, Math.round((image?.width ?? 1) * scale));
  const height = Math.max(1, Math.round((image?.height ?? 1) * scale));
  const locked = disabled || !onChange;
  const point = value ?? { u: .5, v: .5, angle: 0 };
  return <details className="my-2 rounded border border-neutral-700 p-2 text-xs">
    <summary className="cursor-pointer font-semibold">{label("grip")}</summary>
    <fieldset disabled={locked} className="mt-2 flex min-w-0 flex-col gap-2">
      {!locked && <p className="text-neutral-400">{label("gripHint")}</p>}
      {hint && <p className="text-neutral-400">{hint}</p>}
      {image ? <AnchorPointCanvas width={width} height={height} point={point} label={label("grip")}
        disabled={locked} draw={ctx => { ctx.imageSmoothingEnabled = false; ctx.drawImage(image, 0, 0, width, height); }}
        onChange={next => { if (!locked) onChange?.(next); }}/>
        : url && failed === url && <p role="status">{label("artUnavailable")}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <NumberField className="w-28" disabled={locked || !image} label={label("angle")} min={-360} max={360} step={1} value={point.angle ?? 0}
          onChange={angle => onChange?.({ ...point, angle })}/>
        <button type="button" className={attachmentButton} disabled={!value} onClick={() => onChange?.()}>{label("resetGrip")}</button>
      </div>
    </fieldset>
  </details>;
}
