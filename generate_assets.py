#!/usr/bin/env python3
"""Generator aset terrain untuk halaman Mercury TUBES AKA.

Pendekatan hemat memori: height field dibangkitkan pada grid KECIL (mis. 360x203)
lalu di-resize dengan bicubic. Rincian garis diambil dari grid itu, bukan dari
piksel gambar. Ini yang membuat 2400x1350 bisa dirender tanpa OOM.

Keluaran:
  assets/terrain-hero.png     2400x1350
  assets/terrain-hero@1x.png  1200x675
  assets/og-terrain.png       1200x675 untuk og:image
  assets/terrain-mark.png     64x64 favicon
  assets/terrain-field.json   (opsional) grid untuk canvas interaktif
"""
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "..", "tubes-pages", "assets")
os.makedirs(OUT, exist_ok=True)

ONYX = (23, 23, 33)
COBALT = (82, 102, 235)
IVORY = (237, 237, 243)
ASH = (195, 195, 204)


# ---------------------------------------------------------------- noise

def value_noise(gh, gw, seed):
    """Sampel acak gh x gw, lalu di-upsample bilinear + smoothstep."""
    rng = np.random.default_rng(seed)
    return rng.random((gh, gw))


def upsample(grid, h, w):
    """Bilinear upsample dengan smoothstep, tanpa array perantara besar."""
    gh, gw = grid.shape
    ys = np.linspace(0, gh - 1, h)
    xs = np.linspace(0, gw - 1, w)
    y0 = np.floor(ys).astype(np.int32)
    x0 = np.floor(xs).astype(np.int32)
    y1 = np.minimum(y0 + 1, gh - 1)
    x1 = np.minimum(x0 + 1, gw - 1)

    ty = (ys - y0)[:, None]
    tx = (xs - x0)[None, :]
    ty = ty * ty * (3 - 2 * ty)
    tx = tx * tx * (3 - 2 * tx)

    row_a = grid[y0]           # (h, gw)
    row_b = grid[y1]
    top = row_a[:, x0] * (1 - tx) + row_a[:, x1] * tx
    bot = row_b[:, x0] * (1 - tx) + row_b[:, x1] * tx
    return top * (1 - ty) + bot * ty


def fbm(h, w, seed=7, octaves=6, base=2, gain=0.5, lac=2.05):
    total = np.zeros((h, w), dtype=np.float32)
    amp, norm, freq = 1.0, 0.0, base
    for o in range(octaves):
        gh = max(2, int(freq))
        gw = max(2, int(freq * w / h))
        total += amp * upsample(value_noise(gh, gw, seed + o * 131), h, w).astype(np.float32)
        norm += amp
        amp *= gain
        freq *= lac
    return total / norm


def ridged(h, w, seed=13, octaves=6):
    total = np.zeros((h, w), dtype=np.float32)
    amp, norm, freq = 1.0, 0.0, 2
    for o in range(octaves):
        gh = max(2, int(freq))
        gw = max(2, int(freq * w / h))
        n = upsample(value_noise(gh, gw, seed + o * 97), h, w).astype(np.float32)
        n = 1.0 - np.abs(n * 2.0 - 1.0)
        total += amp * n * n
        norm += amp
        amp *= 0.52
        freq *= 2.1
    return total / norm


# ---------------------------------------------------------------- field

def height_field(h, w, seed=7):
    base = fbm(h, w, seed=seed, octaves=6)
    ridge = ridged(h, w, seed=seed + 41, octaves=6)

    depth = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    crest = np.exp(-((depth - 0.30) ** 2) / 0.075).astype(np.float32)

    field = base * 0.40 + ridge * crest * 1.32

    xs = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    field -= np.exp(-(xs ** 2) / 0.15) * 0.20 * (0.4 + depth)

    field -= field.min()
    field /= max(1e-6, field.max())
    return field


# ---------------------------------------------------------------- render

def draw_terrain(W, H, field, seed=7):
    """Gambar wireframe pada kanvas W x H dari height field KH = field.shape.

    Semua proyeksi dihitung per baris/kolom grid, bukan per piksel.
    """
    h, w = field.shape
    img = Image.new("RGB", (W, H), ONYX)
    d = ImageDraw.Draw(img, "RGBA")

    # --- langit: gradien onyx -> cobalt gelap di horizon
    horizon = int(H * 0.62)
    for y in range(horizon):
        t = (y / max(1, horizon - 1)) ** 2.3
        r = int(ONYX[0] + (34 - ONYX[0]) * t)
        g = int(ONYX[1] + (37 - ONYX[1]) * t)
        b = int(ONYX[2] + (62 - ONYX[2]) * t)
        d.line([(0, y), (W, y)], fill=(r, g, b))

    # --- glow cobalt di balik punggungan
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W * 0.26, H * 0.05, W * 0.74, H * 0.55],
               fill=(COBALT[0], COBALT[1], COBALT[2], 30))
    glow = glow.filter(ImageFilter.GaussianBlur(110))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    d = ImageDraw.Draw(img, "RGBA")

    # --- proyeksi perspektif per baris
    near, far = 0.46, 1.0
    zs = np.linspace(near, far, h, dtype=np.float32)
    scale = 1.0 / zs
    xs = np.linspace(-1.45, 1.45, w, dtype=np.float32)

    px = xs[None, :] * scale[:, None]
    py = (field - 0.40) * scale[:, None]

    sx = W * 0.5 + px * (W * 0.30)
    sy = H * 0.63 - py * (H * 0.42)

    # --- kontur horizontal
    step = max(1, h // 210)
    for row in range(0, h - step, step):
        depth = float(zs[row])
        fade = max(0.0, min(1.0, (far - depth) / 0.42))
        alpha = int(20 + 128 * fade)

        peak = float(field[row].max())
        mix = max(0.0, min(1.0, (peak - 0.42) / 0.40))
        r = int(ASH[0] * (1 - mix) + COBALT[0] * mix)
        g = int(ASH[1] * (1 - mix) + COBALT[1] * mix)
        b = int(ASH[2] * (1 - mix) + COBALT[2] * mix)

        pts = [(float(sx[row, c]), float(sy[row, c])) for c in range(0, w, 2)]
        if len(pts) > 2:
            width = 3 if fade > 0.72 else (2 if fade > 0.34 else 1)
            d.line(pts, fill=(r, g, b, alpha), width=width, joint="curve")

    # --- rusuk vertikal, lebih jarang
    col_step = max(2, w // 64)
    for col in range(0, w, col_step):
        pts = [(float(sx[r, col]), float(sy[r, col])) for r in range(0, h, max(1, h // 120))]
        if len(pts) > 2:
            depth = float(zs[h // 2])
            fade = max(0.0, min(1.0, (far - depth) / 0.42))
            d.line(pts, fill=(ASH[0], ASH[1], ASH[2], int(8 + 40 * fade)),
                   width=1, joint="curve")

    # --- kabut bawah
    fog = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fog)
    fd.rectangle([0, int(H * 0.60), W, H], fill=(ONYX[0], ONYX[1], ONYX[2], 205))
    fog = fog.filter(ImageFilter.GaussianBlur(80))
    img = Image.alpha_composite(img.convert("RGBA"), fog).convert("RGB")

    # --- vignette tepi
    vig = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vig)
    band = int(W * 0.28)
    for i in range(band):
        a = int(165 * (1 - i / band) ** 1.6)
        vd.line([(i, 0), (i, H)], fill=(ONYX[0], ONYX[1], ONYX[2], a))
        vd.line([(W - 1 - i, 0), (W - 1 - i, H)], fill=(ONYX[0], ONYX[1], ONYX[2], a))
    img = Image.alpha_composite(img.convert("RGBA"), vig).convert("RGB")

    return img


def render_mark(size=64):
    s = size * 8
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    pad = s * 0.12
    base = s - pad

    def to_px(fx, fy):
        return (pad + fx * (s - 2 * pad), base - fy * (s - 2 * pad * 1.5))

    white = [to_px(*p) for p in [(0.02, 0.04), (0.28, 0.60), (0.52, 0.18), (0.76, 0.52), (0.98, 0.08)]]
    cobalt = [to_px(*p) for p in [(0.12, 0.00), (0.36, 0.32), (0.54, 0.12), (0.80, 0.36), (0.94, 0.04)]]

    d.line(white, fill=IVORY + (255,), width=max(2, s // 44), joint="curve")
    d.line(cobalt, fill=COBALT + (240,), width=max(2, s // 52), joint="curve")

    r = max(2, s // 30)
    cx, cy = to_px(0.28, 0.60)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=COBALT + (255,))

    return img.resize((size, size), Image.Resampling.LANCZOS)


def export_field(field, path, max_w=360):
    """Simpan grid ternormalisasi sebagai JSON kecil untuk canvas interaktif."""
    h, w = field.shape
    stride_r = max(1, h // 200)
    stride_c = max(1, w // max_w)
    sub = field[::stride_r, ::stride_c]
    payload = {
        "rows": int(sub.shape[0]),
        "cols": int(sub.shape[1]),
        "data": [round(float(v), 4) for v in sub.ravel()],
        "catatan": "grid height field ternormalisasi 0..1, dibangkitkan generate_assets.py",
    }
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, separators=(",", ":"))
    return os.path.getsize(path)


def main():
    print("height field 380x214 ...")
    field = height_field(214, 380, seed=7)
    print("  range", round(float(field.min()), 3), round(float(field.max()), 3))

    print("render 2400x1350 ...")
    big = draw_terrain(2400, 1350, field, seed=7)
    p = os.path.join(OUT, "terrain-hero.png")
    big.save(p, optimize=True, compress_level=7)
    print("  ", p, os.path.getsize(p), "byte")

    small = big.resize((1200, 675), Image.Resampling.LANCZOS)
    p2 = os.path.join(OUT, "terrain-hero@1x.png")
    small.save(p2, optimize=True, compress_level=7)
    print("  ", p2, os.path.getsize(p2), "byte")

    p3 = os.path.join(OUT, "og-terrain.png")
    small.save(p3, optimize=True, compress_level=7)
    print("  ", p3, os.path.getsize(p3), "byte")

    mark = render_mark(64)
    p4 = os.path.join(OUT, "terrain-mark.png")
    mark.save(p4, optimize=True)
    print("  ", p4, os.path.getsize(p4), "byte")

    p5 = os.path.join(OUT, "terrain-field.json")
    size = export_field(field, p5)
    print("  ", p5, size, "byte")


if __name__ == "__main__":
    main()
