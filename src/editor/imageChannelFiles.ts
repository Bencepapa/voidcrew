import { normalPixelsFromDepth } from "./channelEditor";
import { decode, encode } from "./imageTools";

export async function normalBlobFromDepth(depth: Blob): Promise<Blob> {
  const image = await decode(depth);
  return encode(new ImageData(normalPixelsFromDepth(image) as Uint8ClampedArray<ArrayBuffer>, image.width, image.height));
}

// a map that does nothing, in the picture's size and cut-out: what a switched off normal (or a pickup's depth) is stored as
export async function flatMap(diffuse: Blob, color: string): Promise<Blob> {
  const image = await decode(diffuse);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(image, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG")), "image/png"));
}
