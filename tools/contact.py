#!/usr/bin/env python3
"""Contact sheet of a folder of PNG stills: python3 tools/contact.py <dir> [--cols 5] [--width 216] → <dir>/contact.jpg"""
import argparse, glob, os
from PIL import Image, ImageDraw
ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('--cols', type=int, default=5); ap.add_argument('--width', type=int, default=216); ap.add_argument('--out')
a = ap.parse_args()
files = sorted(f for f in glob.glob(os.path.join(a.dir, '*.png')))
ims = [Image.open(f).convert('RGB') for f in files]
w = a.width; h = int(ims[0].height * w / ims[0].width); rows = (len(ims) + a.cols - 1) // a.cols
sheet = Image.new('RGB', (a.cols * w, rows * (h + 18)), (20, 20, 20)); d = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(zip(files, ims)):
    x, y = (i % a.cols) * w, (i // a.cols) * (h + 18)
    sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y + 18)); d.text((x + 4, y + 3), os.path.basename(f)[:-4], fill=(230, 230, 230))
out = a.out or os.path.join(a.dir, 'contact.jpg'); sheet.save(out, quality=88); print(out)
