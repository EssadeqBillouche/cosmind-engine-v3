#!/usr/bin/env python3
"""Illustrative Late-Ordovician Earth (~466 Ma) day map, 2048×1024 equirectangular (Blue Marble layout: lon −180…180).
Not a reconstruction: continent placement follows the broad picture (Gondwana sprawling from the south pole to the
equator, Laurentia on the equator, Baltica in the south, Siberia near the equator), with wide shallow shelf seas
and barren land (no land plants yet). Used only so the 466-million-years shots stop showing today's continents.
  python3 videos/002-earth-had-rings/assets-src/ordovician_map.py assets/textures/earth_ordovician_illustrative_2048.jpg
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

W, H = 2048, 1024
lon = (np.arange(W) + 0.5) / W * 360 - 180
lat = 90 - (np.arange(H) + 0.5) / H * 180
LON, LAT = np.meshgrid(np.radians(lon), np.radians(lat))
P = np.stack([np.cos(LAT) * np.cos(LON), np.sin(LAT), np.cos(LAT) * np.sin(LON)], -1)

def hash3(i, j, k, s):
    h = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ (s * 2654435761)
    h = (h ^ (h >> 13)) * 1274126177
    return ((h ^ (h >> 16)) & 0xFFFFFF) / float(0xFFFFFF)

def vnoise(p, f, s):
    q = p * f; i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (t[..., 0] if dx else 1 - t[..., 0]) * (t[..., 1] if dy else 1 - t[..., 1]) * (t[..., 2] if dz else 1 - t[..., 2])
                out = out + w * hash3(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, s)
    return out

def fbm(p, f, s, oct=6):
    a, tot, out = 1.0, 0.0, 0
    for o in range(oct):
        out = out + a * vnoise(p, f * 2 ** o, s + o); tot += a; a *= 0.5
    return out / tot

Q = P + 0.38 * np.stack([fbm(P, 1.6, 61, 4) - 0.5, fbm(P, 1.6, 71, 4) - 0.5, fbm(P, 1.6, 81, 4) - 0.5], -1)
Q = Q + 0.12 * np.stack([fbm(Q, 5.0, 62, 4) - 0.5, fbm(Q, 5.0, 72, 4) - 0.5, fbm(Q, 5.0, 82, 4) - 0.5], -1)
Q = Q / np.linalg.norm(Q, axis=-1, keepdims=True)

def blob(la, lo, r):
    c = np.array([np.cos(np.radians(la)) * np.cos(np.radians(lo)), np.sin(np.radians(la)), np.cos(np.radians(la)) * np.sin(np.radians(lo))])
    ang = np.degrees(np.arccos(np.clip(Q @ c, -1, 1)))
    return np.exp(-(ang / r) ** 2)

masses = [(-55, 35, 30), (-40, 60, 22), (-24, 80, 18), (-8, 104, 13), (-70, -10, 20), (-34, 12, 14), (-60, 90, 16),  # Gondwana
          (4, 8, 14), (-6, 24, 11), (12, -6, 9), (-24, -38, 10), (-16, -28, 7), (14, 148, 10), (6, 160, 6), (2, -80, 9),
          (-16, -44, 4), (24, 120, 4), (-10, -8, 4), (30, -150, 3), (-2, 178, 3)]
f = sum(blob(*m) for m in masses)
warp = fbm(P, 2.2, 11) - 0.5
f = np.clip(f, 0, 1.0) + 0.55 * (fbm(Q, 3.2, 17) - 0.5) + 0.32 * (fbm(P, 11.0, 23) - 0.5) - 0.48
# high sea level: shallow seas flood the continents' interiors
f = f - 0.55 * np.clip((fbm(Q, 4.5, 91) - 0.56) / 0.12, 0, 1) * np.clip(f / 0.15, 0, 1)
land = f > 0; shelf = (f > -0.13) & ~land

deep = np.array([8, 22, 60.]); deep2 = np.array([16, 44, 98.])
img = deep + (deep2 - deep) * fbm(P, 3.0, 5)[..., None]
sh = np.clip((f + 0.13) / 0.13, 0, 1)[..., None]
shelfc = np.array([38, 112, 142.]) * (0.85 + 0.3 * fbm(P, 12, 9)[..., None])
img = np.where(shelf[..., None], img * (1 - sh ** 1.5) + shelfc * sh ** 1.5, img)
rock = fbm(P, 9.0, 31) * 0.6 + fbm(P, 2.5, 33) * 0.4; red = fbm(P, 4.0, 41)
landc = np.array([140, 114, 88.]) * (0.72 + 0.5 * rock[..., None])
landc = landc * (1 - 0.35 * red[..., None]) + np.array([158, 98, 70.]) * 0.35 * red[..., None]
relief = fbm(P, 16, 51, 5)
gy, gx = np.gradient(relief)
shade = np.clip(1.0 + 9.0 * (gx - gy), 0.6, 1.35)[..., None]
coast = np.clip(1 - f / 0.035, 0, 1)[..., None]
landc = landc * shade * (1 - 0.25 * coast) + np.array([190, 168, 130.]) * 0.25 * coast
img = np.where(land[..., None], landc, img)
im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
im.save(sys.argv[1], quality=90)
print('land %.0f%%' % (land.mean() * 100), sys.argv[1])
