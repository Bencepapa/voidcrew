"""Cut the item itself out of the framed icons, for things lying in the room (assets/loot-*.webp)."""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

NAMES = "s7-00 s7-01 s7-02 s7-03 s7-04 s7-06 s7-07 s9-15 s10-00 s10-04 s10-08 s10-13 s10-14".split()
for name in NAMES:
    rgb = np.array(Image.open(f"assets/{name}.webp").convert("RGB")).astype(float)
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    if name.startswith("s7"):  # round medallion: stay inside the gold ring
        inner = ((xx - w / 2) / (w * .375)) ** 2 + ((yy - h / 2) / (h * .375)) ** 2 < 1
    else:  # square frame
        inner = (abs(xx - w / 2) < w * .39) & (abs(yy - h / 2) < h * .39)
    dark = rgb.max(axis=2) < 68
    # background: dark pixels reachable from the rim of the inner area
    rim = inner & ~ndimage.binary_erosion(inner, iterations=3)
    labels, _ = ndimage.label(dark & inner)
    back = np.isin(labels, np.unique(labels[rim & dark])) & (labels > 0)
    item = inner & ~back
    item = ndimage.binary_opening(item, iterations=2)
    labels, count = ndimage.label(item)
    sizes = ndimage.sum(item, labels, range(1, count + 1))
    item = np.isin(labels, 1 + np.flatnonzero(sizes > sizes.max() * .08))
    item = ndimage.binary_fill_holes(item)
    if name == "s7-03":  # the gap between bow and string is background too
        labels, count = ndimage.label(dark & item)
        sizes = ndimage.sum(dark, labels, range(1, count + 1))
        item &= ~np.isin(labels, 1 + np.flatnonzero(sizes > 2000))
    alpha = Image.fromarray((item * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))
    out = Image.open(f"assets/{name}.webp").convert("RGB")
    out.putalpha(alpha)
    out.crop(alpha.point(lambda v: 255 if v > 20 else 0).getbbox()).save(f"assets/loot-{name}.webp", quality=90)
c = Image.new("RGBA", (1500, 900), (110, 100, 90, 255))
for i, name in enumerate(NAMES):
    im = Image.open(f"assets/loot-{name}.webp")
    im.thumbnail((290, 290))
    c.alpha_composite(im, ((i % 5) * 300, (i // 5) * 300))
c.save(r"C:/Users/Bence/AppData/Local/Temp/claude/s/534338730871/scratchpad/loot.png")
