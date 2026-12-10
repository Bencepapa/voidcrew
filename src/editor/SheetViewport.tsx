import { useEffect, useRef, type ReactNode } from "react";
import { t } from "../i18n";

// CSS fits the canvas in both axes. Zoom changes only its on-screen transform,
// so the drawing and editing tools keep their original pixel coordinates.
export function SheetViewport({children, height}: {children: ReactNode; height: string}) {
  const frame = useRef<HTMLDivElement>(null);
  const reset = useRef<() => void>(() => {});
  useEffect(() => {
    const host = frame.current!;
    const canvas = host.querySelector("canvas")!;
    let scale = 1, x = 0, y = 0;
    // The canvas fills the box in both axes, small sheets enlarged too (a 4K screen);
    // its box stays the drawn image's, so pointer positions need no correction.
    const size = () => {
      if (!canvas.width || !canvas.height) return;
      const by = Math.min(host.clientWidth / canvas.width, host.clientHeight / canvas.height);
      canvas.style.width = `${canvas.width * by}px`;
      canvas.style.height = `${canvas.height * by}px`;
    };
    const fit = () => {
      scale = 1; x = 0; y = 0;
      canvas.style.transform = "";
      size();
    };
    reset.current = fit;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const bounds = host.getBoundingClientRect();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1);
      const next = Math.min(16, Math.max(1, scale * Math.exp(-delta * .002)));
      const ratio = next / scale;
      const px = event.clientX - bounds.left - bounds.width / 2;
      const py = event.clientY - bounds.top - bounds.height / 2;
      const image = canvas.getBoundingClientRect();
      const limitX = Math.max(0, (image.width * ratio - bounds.width) / 2);
      const limitY = Math.max(0, (image.height * ratio - bounds.height) / 2);
      x = Math.max(-limitX, Math.min(limitX, px + (x - px) * ratio));
      y = Math.max(-limitY, Math.min(limitY, py + (y - py) * ratio));
      scale = next;
      canvas.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
    };
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    // (another sheet or cell size: refit, the zoom stays)
    const resized = new MutationObserver(size);
    resized.observe(canvas, { attributeFilter: ["width", "height"] });
    // drag with the middle button to move a zoomed view
    let held: { px: number; py: number } | null = null;
    const place = () => {
      const limitX = Math.max(0, (canvas.offsetWidth * scale - host.clientWidth) / 2);
      const limitY = Math.max(0, (canvas.offsetHeight * scale - host.clientHeight) / 2);
      x = Math.max(-limitX, Math.min(limitX, x));
      y = Math.max(-limitY, Math.min(limitY, y));
      canvas.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
    };
    const grab = (event: PointerEvent) => {
      if (event.button !== 1) return;
      event.preventDefault();
      host.setPointerCapture(event.pointerId);
      held = { px: event.clientX - x, py: event.clientY - y };
    };
    const pan = (event: PointerEvent) => {
      if (!held) return;
      x = event.clientX - held.px;
      y = event.clientY - held.py;
      place();
    };
    const drop = () => { held = null; };
    host.addEventListener("pointerdown", grab);
    host.addEventListener("pointermove", pan);
    host.addEventListener("pointerup", drop);
    host.addEventListener("pointercancel", drop);
    host.addEventListener("wheel",wheel,{passive:false});
    return () => {
      observer.disconnect();
      resized.disconnect();
      host.removeEventListener("wheel",wheel);
      host.removeEventListener("pointerdown", grab);
      host.removeEventListener("pointermove", pan);
      host.removeEventListener("pointerup", drop);
      host.removeEventListener("pointercancel", drop);
    };
  }, []);
  return <div className="min-w-0">
    <div ref={frame} style={{height}} className="grid place-items-center overflow-hidden bg-neutral-900 [&>canvas]:min-h-0 [&>canvas]:min-w-0 [&>canvas]:[image-rendering:pixelated]" >{children}</div>
    <div className="flex items-center gap-2 text-neutral-400"><button type="button" className="rounded border border-neutral-600 px-2" onClick={()=>reset.current()}>{t("editorShell.sheet.fit")}</button>{t("editorShell.sheet.wheelToZoom")}</div>
  </div>;
}
