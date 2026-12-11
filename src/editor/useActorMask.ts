import { useEffect, useMemo, useState } from "react";
import { coverPixels, maskEmpty } from "../game/actorMask";
import type { Rect } from "../game/actorMask";

// The editor's copy of an actor's cover mask: a canvas the size of the sheet,
// painted in place; `version` counts the changes to it.
export interface ActorMask {
  canvas: HTMLCanvasElement;
  // the figure's pixels under one channel, of one cell
  cover: (rect: Rect, channel: number) => HTMLCanvasElement;
  version: number;
  changed: () => void;
  // as the file to save (null: nothing painted)
  blob: () => Promise<Blob | null>;
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext("2d", { willReadFrequently: true })! };
}

export function useActorMask(image: HTMLImageElement | null, url: string | null | undefined): ActorMask | null {
  const [canvases, setCanvases] = useState<{ image: HTMLImageElement; url: string | null; mask: HTMLCanvasElement; figure: CanvasRenderingContext2D } | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!image) return;
    let live = true;
    const mask = canvasOf(image.width, image.height);
    const figure = canvasOf(image.width, image.height);
    figure.ctx.drawImage(image, 0, 0);
    mask.ctx.fillStyle = "#000";
    mask.ctx.fillRect(0, 0, image.width, image.height);
    const done = () => { if (live) setCanvases({ image, url: url ?? null, mask: mask.canvas, figure: figure.ctx }); };
    if (!url) done();
    else {
      const saved = new Image();
      saved.onload = () => { mask.ctx.drawImage(saved, 0, 0, image.width, image.height); done(); };
      saved.onerror = done;
      saved.src = url;
    }
    return () => { live = false; };
  }, [image, url]);

  return useMemo(() => {
    // (while a saved stroke reloads, the canvas just painted stays)
    if (!canvases || canvases.image !== image) return null;
    const { mask, figure } = canvases;
    const ctx = mask.getContext("2d")!;
    const covers = new Map<string, HTMLCanvasElement>();
    return {
      canvas: mask,
      version,
      changed: () => setVersion(n => n + 1),
      cover: ({ x, y, w, h }, channel) => {
        const key = `${x},${y},${channel}`;
        let cover = covers.get(key);
        if (!cover) {
          const out = canvasOf(w, h);
          const pixels = coverPixels(figure.getImageData(x, y, w, h).data, ctx.getImageData(x, y, w, h).data, channel);
          out.ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
          covers.set(key, cover = out.canvas);
        }
        return cover;
      },
      blob: () => maskEmpty(ctx.getImageData(0, 0, mask.width, mask.height).data) ? Promise.resolve(null)
        : new Promise((resolve, reject) => mask.toBlob(b => b ? resolve(b) : reject(new Error("PNG encoding failed")), "image/png")),
    };
  }, [canvases, image, version]);
}
