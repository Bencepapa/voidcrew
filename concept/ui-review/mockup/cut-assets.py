# Cuts the generated UI sheets into single images (by alpha) into ./assets.
import os, glob
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'generated')
OUT = os.path.join(HERE, 'assets')

def pieces(path, min_area=1500):
    im = Image.open(path).convert('RGBA')
    mask = np.array(im.getchannel('A')) > 60
    lab, n = ndimage.label(mask)
    found = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        ys, xs = sl
        if (lab[sl] == i + 1).sum() < min_area:
            continue
        a = np.array(im.crop((xs.start, ys.start, xs.stop, ys.stop)))
        a[..., 3] = np.where(lab[sl] == i + 1, a[..., 3], 0)
        found.append((xs.start, ys.start, xs.stop, ys.stop, Image.fromarray(a)))
    # reading order: rows by vertical centre, then left to right
    found.sort(key=lambda p: (p[1] + p[3]) / 2)
    rows = []
    for p in found:
        c = (p[1] + p[3]) / 2
        if rows and c - rows[-1][0] < 80:
            rows[-1][1].append(p)
        else:
            rows.append([c, [p]])
    return [p for _, r in rows for p in sorted(r, key=lambda p: p[0])]

def main():
    os.makedirs(OUT, exist_ok=True)
    for f in sorted(glob.glob(os.path.join(SRC, '*.png'))):
        name = os.path.basename(f)[:-4]
        if name.startswith('8 '):
            im = Image.open(f).convert('RGBA')
            im = im.crop(im.getbbox()); im.thumbnail((600, 600))
            who = name.split('portre ')[1].split()[0].lower()
            im.save(os.path.join(OUT, f'portrait-{who}.webp'), quality=90)
            continue
        num = name.split()[0]
        ps = pieces(f)
        for i, p in enumerate(ps):
            p[4].save(os.path.join(OUT, f's{num}-{i:02d}.webp'), quality=92)
        print(name, [(f's{num}-{i:02d}', p[4].size) for i, p in enumerate(ps)])

main()
