import type { ActorSheetLayout } from "../game/actorSheets";

export function drawFrame(
  ctx: CanvasRenderingContext2D, image: HTMLImageElement | HTMLCanvasElement, layout: Pick<ActorSheetLayout, "cols" | "rows">,
  col: number, row: number, x: number, y: number, w: number, h: number,
  [dx, dy]: readonly [number, number] = [0, 0], mirror = false,
) {
  const cellW = image.width / layout.cols;
  const cellH = image.height / layout.rows;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(mirror ? x + w : x, y);
  if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(image, col * cellW, row * cellH, cellW, cellH, dx * w / cellW, dy * h / cellH, w, h);
  ctx.restore();
}
