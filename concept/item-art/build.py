"""python build.py prompts   -> prompts/<sheet>.txt (one Codex image prompt per sheet)
   python build.py cut       -> out/<id>.webp, transparent, from sheets/<sheet>.png (magenta background)"""
import sys, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage
from items import STYLE, POSE, SHEETS

HERE = pathlib.Path(__file__).parent

def prompt(sheet, rows):
    cols = 4
    lines = [f"{i + 1}. {en}" for i, (_, _, en) in enumerate(rows)]
    return (f"{STYLE}\n{POSE}\nCreate ONE image, 1536x1024, a clean grid of {cols} columns and {-(-len(rows) // cols)} rows "
            f"(read left to right, top to bottom), with these {len(rows)} items:\n" + "\n".join(lines) +
            "\nNo labels. Do not add any extra items.")

def cut(sheet, rows):
    src = HERE / "sheets" / f"{sheet}.png"
    im = Image.open(src).convert("RGB")
    a = np.asarray(im).astype(int)
    # magenta distance: keyed pixels are close to (255, 0, 255)
    d = np.abs(a[..., 0] - 255) + a[..., 1] + np.abs(a[..., 2] - 255)
    fg = d > 150
    fg = ndimage.binary_opening(fg, iterations=1)
    lab, n = ndimage.label(ndimage.binary_dilation(fg, iterations=12))  # merge the parts of one item
    boxes = [(sl, ndimage.sum(fg, lab, i + 1)) for i, sl in enumerate(ndimage.find_objects(lab))]
    boxes = [b for b in boxes if b[1] > 1500]
    if len(boxes) != len(rows):
        print(f"{sheet}: found {len(boxes)} items, expected {len(rows)} - check the sheet"); 
    # row-major order: group by row centre
    boxes.sort(key=lambda b: (b[0][0].start + b[0][0].stop) / 2)
    per = -(-len(boxes) // (-(-len(rows) // 4))) if boxes else 4
    ordered = []
    for r in range(0, len(boxes), 4):
        ordered += sorted(boxes[r:r + 4], key=lambda b: b[0][1].start)
    (HERE / "out").mkdir(exist_ok=True)
    for (sl, _), (fid, name, _) in zip(ordered, rows):
        y0, y1, x0, x1 = max(sl[0].start - 6, 0), sl[0].stop + 6, max(sl[1].start - 6, 0), sl[1].stop + 6
        crop = a[y0:y1, x0:x1]
        dd = np.abs(crop[..., 0] - 255) + crop[..., 1] + np.abs(crop[..., 2] - 255)
        alpha = np.clip((dd - 90) / 120, 0, 1)  # soft edge between the key colour and the item
        rgb = crop.astype(float)
        # remove magenta spill on the edge pixels
        spill = (1 - alpha)[..., None] * np.array([255, 0, 255])
        rgb = np.where(alpha[..., None] > 0, (rgb - spill) / np.maximum(alpha[..., None], .05), rgb).clip(0, 255)
        out = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), "RGBA")
        out.save(HERE / "out" / f"{fid}.webp", quality=92)
    print(f"{sheet}: {len(ordered)} cut")

if __name__ == "__main__":
    mode = sys.argv[1]
    only = sys.argv[2:] 
    for sheet, rows in SHEETS.items():
        if only and sheet not in only: continue
        if mode == "prompts":
            (HERE / "prompts").mkdir(exist_ok=True)
            (HERE / "prompts" / f"{sheet}.txt").write_text(prompt(sheet, rows), encoding="utf-8")
        elif mode == "cut":
            cut(sheet, rows)
