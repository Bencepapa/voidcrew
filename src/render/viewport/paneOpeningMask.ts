type AlphaMask = { alpha: Uint8Array; width: number; height: number };
const masks = new Map<string, AlphaMask | null>();

// Direct hits need the full-resolution alpha, including thin frame details.
export function paneOpeningTest(url: string): (u: number, row: number) => boolean {
  if (!masks.has(url)) {
    masks.set(url, null);
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const { naturalWidth: width, naturalHeight: height } = image;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(image, 0, 0);
      const rgba = context.getImageData(0, 0, width, height).data;
      masks.set(url, { alpha: Uint8Array.from({ length: width * height }, (_, i) => rgba[i * 4 + 3]), width, height });
    };
    image.src = url;
  }
  return (u, row) => {
    const mask = masks.get(url);
    if (!mask) return false;
    const { alpha, width, height } = mask;
    const x = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
    const y = Math.min(height - 1, Math.max(0, Math.floor(row * height)));
    return alpha[y * width + x] < 128;
  };
}
