// The repacking of a sheet's image files (see sheetSlicing.ts): the colour map
// and the maps that go with it are cut the same way.

import { t } from "../i18n";
import { decode, encode, MAX_PNG_BYTES } from "./imageTools";
import { cropCells, repackSheet, slicedCell, trimToFit, type Pixels, type SheetSlicing } from "./sheetSlicing";

export interface SheetFiles { diffuse: Blob; normal?: Blob | null; emissive?: Blob | null; mask?: Blob | null }
// the sheet as it was before cutting, kept in the draft so it can be cut again
export interface SheetSource extends SheetFiles { slicing: SheetSlicing }

// a map of another resolution than the colour map is stretched to it first
async function sized(blob: Blob, width: number, height: number): Promise<ImageData> {
  const image = await decode(blob);
  if (image.width === width && image.height === height) return image;
  const from = document.createElement("canvas");
  from.width = image.width;
  from.height = image.height;
  from.getContext("2d")!.putImageData(image, 0, 0);
  const to = document.createElement("canvas");
  to.width = width;
  to.height = height;
  const ctx = to.getContext("2d")!;
  ctx.drawImage(from, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

export async function repackFiles(files: SheetFiles, slicing: SheetSlicing) {
  const cols = slicing.xs.length - 1, rows = slicing.ys.length - 1;
  const diffuse = await decode(files.diffuse);
  const colour = repackSheet(diffuse, slicing);
  // (too big for a sheet: the cells give up empty margin)
  const trim = trimToFit(colour, cols, rows, 2048);
  if (!trim) throw new Error(t("assetManager.slicer.tooBig", { width: colour.width, height: colour.height }));
  const cell: [number, number] = [slicedCell(slicing)[0] - 2 * trim.side, slicedCell(slicing)[1] - trim.top];
  const width = cell[0] * cols, height = cell[1] * rows;
  const write = async (packed: Pixels) => {
    const out = cropCells(packed, cols, rows, trim.top, trim.side);
    const blob = await encode(new ImageData(new Uint8ClampedArray(out.data), out.width, out.height));
    if (blob.size > MAX_PNG_BYTES) throw new Error(t("assetManager.npcSheet.fileError"));
    return blob;
  };
  const pack = (image: ImageData, fill: readonly [number, number, number, number]) => write(repackSheet(image, slicing, fill));
  const extra = async (blob: Blob | null | undefined, fill: readonly [number, number, number, number]) =>
    blob ? pack(await sized(blob, diffuse.width, diffuse.height), fill) : null;
  return {
    diffuse: await write(colour),
    // (empty: a flat normal, no glow)
    normal: await extra(files.normal, [128, 128, 255, 255]),
    emissive: await extra(files.emissive, [0, 0, 0, 255]),
    mask: await extra(files.mask, [0, 0, 0, 255]),
    width, height, cell,
  };
}
