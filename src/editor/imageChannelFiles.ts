import { normalPixelsFromDepth } from "./channelEditor";
import { decode, encode } from "./imageTools";

export async function normalBlobFromDepth(depth: Blob): Promise<Blob> {
  const image = await decode(depth);
  return encode(new ImageData(normalPixelsFromDepth(image) as Uint8ClampedArray<ArrayBuffer>, image.width, image.height));
}
