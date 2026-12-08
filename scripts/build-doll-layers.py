#!/usr/bin/env python3
"""
O(N) 3-Layer Paper-Doll Modular Layer Slicer for Closet Atelier.
Takes canonical 3:4 studio plates (each garment rendered ONCE via gemini-3.1-flash-image)
and slices them into aligned, lightweight 768x1024 modular layers:
  - public/images/doll/bottom/<id>.jpg   (z-0:  full canvas with high trouser waistband & legs)
  - public/images/doll/shoe/<id>.webp    (z-10: feathered ankle-to-floor footwear strip)
  - public/images/doll/top/<id>.webp     (z-20: Capa 1 Base — head-to-hem top garment layer)
  - public/images/doll/mid/<id>.webp     (z-30: Capa 2 Mid-Layer — open hoodie/sweater over Capa 1)
  - public/images/doll/outer/<id>.webp   (z-40: Capa 3 Outer Jacket/Blazer/Coat — ready for Batch 4+)
Writes data/doll-layers.json for 0ms client-side Z-order stacking.
"""
import json
import math
import os
from collections import deque
from PIL import Image, ImageChops, ImageFilter, ImageStat

ROOT = "/home/antigravity/alvaroaubele/Closet"
TRYON_DIR = os.path.join(ROOT, "public", "images", "tryon")
PLATES_DIR = os.path.join(TRYON_DIR, "plates")
DOLL_DIR = os.path.join(ROOT, "public", "images", "doll")
OUT_JSON = os.path.join(ROOT, "data", "doll-layers.json")

W, H = 768, 1024

# Capa 1: Base Tops (ALL 20 real tops — active + consider_remove/archivable!)
TOP_SOURCES = {
    # Active core tops (11)
    "b1-08": os.path.join(TRYON_DIR, "chukka-0.jpg"),
    "b1-05": os.path.join(PLATES_DIR, "top-b1-05.jpg"),
    "b1-06": os.path.join(PLATES_DIR, "top-b1-06.jpg"),
    "b1-04": os.path.join(TRYON_DIR, "sage-slate-superstar.jpg"),
    "b3-03": os.path.join(TRYON_DIR, "salmon-navy-superstar.jpg"),
    "b3-07": os.path.join(TRYON_DIR, "striped-navy-chukka.jpg"),
    "b3-08": os.path.join(PLATES_DIR, "top-b3-08.jpg"),
    "b3-09": os.path.join(PLATES_DIR, "top-b3-09.jpg"),
    "b3-10": os.path.join(PLATES_DIR, "top-b3-10.jpg"),
    "b3-14": os.path.join(TRYON_DIR, "polo-cream-navy-nautico.jpg"),
    "b3-16": os.path.join(TRYON_DIR, "shirt-white-charcoal-derby.jpg"),
    # Consider-remove / archivable tops (9) — 100% rendered so nothing is missing!
    "b1-01": os.path.join(PLATES_DIR, "top-b1-01.jpg"),
    "b1-02": os.path.join(PLATES_DIR, "top-b1-02.jpg"),
    "b1-03": os.path.join(PLATES_DIR, "top-b1-03.jpg"),
    "b1-07": os.path.join(PLATES_DIR, "top-b1-07.jpg"),
    "b3-12": os.path.join(PLATES_DIR, "top-b3-12.jpg"),
    "b3-13": os.path.join(PLATES_DIR, "top-b3-13.jpg"),
    "b3-15": os.path.join(PLATES_DIR, "top-b3-15.jpg"),
    "b3-17": os.path.join(PLATES_DIR, "top-b3-17.jpg"),
    "b3-18": os.path.join(PLATES_DIR, "top-b3-18.jpg"),
}

# Button-down shirts with naturally curved hems
CURVED_HEM_IDS = {"b3-16", "b3-17"}

# Capa 2: Mid-Layers (zip hoodies, open cardigans, sweaters worn OVER Capa 1)
MID_SOURCES = {
    "b3-19": os.path.join(TRYON_DIR, "hoodie-charcoal-superstar.jpg"),
}

# Capa 3: Outer Layers (jackets, blazers, coats worn OVER Capa 1 + Capa 2 — ready for Batch 4+)
OUTER_SOURCES: dict[str, str] = {}

# Bottoms (ALL 7 trousers — high visible waistbands so EVERY top & curved hem overlaps cleanly)
BOTTOM_SOURCES = {
    "b1-10": os.path.join(TRYON_DIR, "white-beige-nautico.jpg"),
    "b1-09": os.path.join(TRYON_DIR, "white-slate-chukka.jpg"),
    "b3-02": os.path.join(TRYON_DIR, "polo-white-linen-nautico.jpg"),
    "b3-05": os.path.join(TRYON_DIR, "polo-white-linen-nautico.jpg"),
    "b3-04": os.path.join(PLATES_DIR, "bottom-b3-04.jpg"),
    "b3-06": os.path.join(PLATES_DIR, "bottom-b3-06.jpg"),
    "b3-11": os.path.join(PLATES_DIR, "bottom-b3-11.jpg"),
}

# Footwear (ALL 7 pairs — active + consider_remove)
SHOE_SOURCES = {
    "b2-01": os.path.join(TRYON_DIR, "chukka-0.jpg"),
    "b2-02": os.path.join(PLATES_DIR, "shoe-b2-02.jpg"),
    "b2-03": os.path.join(TRYON_DIR, "black-slate-nautico.jpg"),
    "b2-04": os.path.join(TRYON_DIR, "black-beige-derby.jpg"),
    "b2-05": os.path.join(TRYON_DIR, "sage-slate-superstar.jpg"),
    "b2-06": os.path.join(PLATES_DIR, "shoe-b2-06.jpg"),
    "b2-07": os.path.join(PLATES_DIR, "shoe-b2-07.jpg"),
}


def color_dist(c1, c2):
    return math.sqrt((c1[0] - c2[0]) ** 2 + (c1[1] - c2[1]) ** 2 + (c1[2] - c2[2]) ** 2)


def load_aligned(src_path: str, ref_face: Image.Image) -> Image.Image:
    im = Image.open(src_path).convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    face_box = (int(W * 0.42), int(H * 0.05), int(W * 0.58), int(H * 0.18))
    best = (999.0, 0, 0)
    for dy in range(-10, 11, 2):
        for dx in range(-10, 11, 2):
            crop = im.crop((face_box[0] + dx, face_box[1] + dy, face_box[2] + dx, face_box[3] + dy))
            mae = sum(ImageStat.Stat(ImageChops.difference(ref_face, crop)).mean) / 3.0
            if mae < best[0]:
                best = (mae, dx, dy)
    _, dx, dy = best
    if dx != 0 or dy != 0:
        shifted = Image.new("RGB", (W, H), im.getpixel((4, 4)))
        shifted.paste(im, (-dx, -dy))
        return shifted
    return im


def build_top_layer(im: Image.Image, out_webp: str, gid: str):
    rgba = im.convert("RGBA")
    px = rgba.load()
    is_curved = gid in CURVED_HEM_IDS

    # Sample trouser color in mid-thighs
    psamples = [
        px[x, y][:3]
        for y in range(int(H * 0.58), int(H * 0.65), 4)
        for x in range(int(W * 0.41), int(W * 0.59), 4)
    ]
    pant_col = tuple(sum(c[i] for c in psamples) / len(psamples) for i in range(3))

    # Sample lower torso color (y=0.40..0.47) so gradient tops like b1-03 match their true hem color
    tsamples = [
        px[x, y][:3]
        for y in range(int(H * 0.40), int(H * 0.47), 4)
        for x in range(int(W * 0.41), int(W * 0.59), 4)
    ]
    top_col = tuple(sum(c[i] for c in tsamples) / len(tsamples) for i in range(3))

    y_start = int(H * 0.46)
    y_end = int(H * 0.55)
    x_left = int(W * 0.345)
    x_right = int(W * 0.655)

    alpha = Image.new("L", (W, H), 0)
    apx = alpha.load()
    for y in range(y_start):
        for x in range(W):
            apx[x, y] = 255

    hem_y = [int(H * 0.506)] * W
    for x in range(x_left, x_right):
        cut = y_start
        streak = 0
        for y in range(y_start, y_end):
            c = px[x, y][:3]
            d_top = color_dist(c, top_col)
            d_pant = color_dist(c, pant_col)
            if d_top < d_pant:
                cut = y
                streak = 0
            else:
                streak += 1
                if streak >= 4:
                    break
        hem_y[x] = cut

    # Median center hem clamped to realistic untucked range [506..534]
    mid_vals = sorted(hem_y[int(W * 0.43) : int(W * 0.57)])
    center_hem = max(506, min(534, mid_vals[len(mid_vals) // 2]))

    if is_curved:
        # Smooth symmetric parabolic shirt hem (zero low-contrast stepping on patterned shirts)
        mid_x = W / 2.0
        half_span = W * 0.145
        smooth = [
            int(center_hem - min(18.0, 16.0 * ((x - mid_x) / half_span) ** 2))
            if x_left <= x < x_right
            else center_hem - 16
            for x in range(W)
        ]
        outer_cut = center_hem - 16
    else:
        # Straight-hem tees / polos / tanks: strict ±3px tolerance eliminates ALL hip-edge notches!
        max_up, max_down = 3, 3
        clamped = [
            max(center_hem - max_up, min(center_hem + max_down, hem_y[x]))
            if x_left <= x < x_right
            else center_hem
            for x in range(W)
        ]
        smooth = list(clamped)
        for x in range(x_left, x_right):
            vals = sorted(
                clamped[max(x_left, min(x_right - 1, x + dx))] for dx in range(-14, 15)
            )
            smooth[x] = vals[len(vals) // 2]
        outer_cut = center_hem

    for x in range(W):
        cut = smooth[x] if x_left <= x < x_right else outer_cut
        for y in range(y_start, H):
            if y <= cut - 2:
                apx[x, y] = 255
            elif y <= cut + 1:
                apx[x, y] = int(255 * (1.0 - (y - (cut - 2)) / 3.0))
            else:
                apx[x, y] = 0

    alpha = alpha.filter(ImageFilter.GaussianBlur(0.8))
    rgba.putalpha(alpha)
    px2 = rgba.load()
    for y in range(H):
        for x in range(W):
            if px2[x, y][3] == 0:
                px2[x, y] = (0, 0, 0, 0)
    rgba.save(out_webp, "WEBP", quality=84, method=4)


def build_open_layer(im: Image.Image, out_webp: str):
    """
    Defect-free Capa 2 / Capa 3 open-front overlay (e.g. open zip hoodie or blazer):
    - Keeps head, outer sleeves, fabric highlights, AND outer studio backdrop 100% OPAQUE
      above the garment hem (so Capa 1's short sleeves NEVER poke out underneath, and bright
      fleece highlights NEVER turn into transparent holes!).
    - Cuts out ONLY ONE contiguous hole: the connected dark inner-tee region inside the center
      zipper/lapel opening (x in [0.43..0.565], y in [0.195..hem]), so ANY Capa 1 top underneath
      shines through cleanly!
    - Everything below the garment hem is transparent so ANY Bottom & Shoe shine through.
    """
    rgba = im.convert("RGBA")
    px = rgba.load()

    # Detect hoodie hem across left & right front panels (grey fleece vs dark charcoal pants)
    psamples = [
        px[x, y][:3]
        for y in range(int(H * 0.58), int(H * 0.65), 4)
        for x in range(int(W * 0.41), int(W * 0.59), 4)
    ]
    pant_col = tuple(sum(c[i] for c in psamples) / len(psamples) for i in range(3))
    jsamples = [
        px[x, y][:3]
        for y in range(int(H * 0.36), int(H * 0.48), 4)
        for x in list(range(int(W * 0.36), int(W * 0.43), 4))
        + list(range(int(W * 0.57), int(W * 0.64), 4))
    ]
    jacket_col = tuple(sum(c[i] for c in jsamples) / len(jsamples) for i in range(3))

    hem_samples = []
    for x in list(range(int(W * 0.38), int(W * 0.44), 2)) + list(
        range(int(W * 0.56), int(W * 0.62), 2)
    ):
        cut = int(H * 0.48)
        streak = 0
        for y in range(int(H * 0.48), int(H * 0.56)):
            c = px[x, y][:3]
            if color_dist(c, jacket_col) < color_dist(c, pant_col):
                cut = y
                streak = 0
            else:
                streak += 1
                if streak >= 4:
                    break
        hem_samples.append(cut)
    hem_samples.sort()
    cut_hem = max(516, min(532, hem_samples[len(hem_samples) // 2]))

    # Start with full opacity above cut_hem, transparent below
    alpha = Image.new("L", (W, H), 0)
    apx = alpha.load()
    for y in range(H):
        if y <= cut_hem - 2:
            a = 255
        elif y <= cut_hem + 1:
            a = int(255 * (1.0 - (y - (cut_hem - 2)) / 3.0))
        else:
            a = 0
        if a > 0:
            for x in range(W):
                apx[x, y] = a

    # Connected-component flood-fill of the dark inner-tee opening ONLY inside the center box
    bx0, bx1 = int(W * 0.43), int(W * 0.565)
    by0, by1 = int(H * 0.195), cut_hem + 2

    def is_inner_tee(x: int, y: int) -> bool:
        r, g, b = px[x, y][:3]
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        sat = max(r, g, b) - min(r, g, b)
        # Inner charcoal tee is distinctly dark & low-saturation (lum ~45..95, sat < 26)
        # while neck skin is warm (r-b > 28, lum > 115) and grey hoodie/lining is bright (lum > 115)
        return lum < 108 and sat < 28

    seed = (W // 2, int(H * 0.35))
    if not is_inner_tee(*seed):
        # Fallback search near center chest
        for sy in range(int(H * 0.25), int(H * 0.48), 4):
            for sx in range(int(W * 0.47), int(W * 0.53), 2):
                if is_inner_tee(sx, sy):
                    seed = (sx, sy)
                    break

    visited = set()
    q = deque([seed])
    visited.add(seed)
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if bx0 <= nx <= bx1 and by0 <= ny <= by1 and (nx, ny) not in visited:
                if is_inner_tee(nx, ny):
                    visited.add((nx, ny))
                    q.append((nx, ny))

    # Fill any tiny isolated 1-2px bright specks strictly inside the horizontal span of the opening
    row_spans: dict[int, tuple[int, int]] = {}
    for x, y in visited:
        if y not in row_spans:
            row_spans[y] = (x, x)
        else:
            lo, hi = row_spans[y]
            row_spans[y] = (min(lo, x), max(hi, x))

    for y, (lo, hi) in row_spans.items():
        for x in range(lo, hi + 1):
            # Only fill specks that are not the bright zipper teeth right at the border
            if (x, y) in visited or (lo + 2 <= x <= hi - 2):
                apx[x, y] = 0

    # Gentle feather on the cutout boundary + hem
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.9))
    rgba.putalpha(alpha)
    px2 = rgba.load()
    for y in range(H):
        for x in range(W):
            if px2[x, y][3] == 0:
                px2[x, y] = (0, 0, 0, 0)
    rgba.save(out_webp, "WEBP", quality=84, method=4)


def build_shoe_layer(im: Image.Image, out_webp: str):
    rgba = im.convert("RGBA")
    alpha = Image.new("L", (W, H), 0)
    apx = alpha.load()
    ay = int(H * 0.884)
    feather = 6
    for y in range(H):
        if y < ay - feather:
            a = 0
        elif y <= ay + feather:
            a = int(255 * (y - (ay - feather)) / (2 * feather))
        else:
            a = 255
        if a > 0:
            for x in range(W):
                apx[x, y] = a
    rgba.putalpha(alpha)
    px2 = rgba.load()
    for y in range(H):
        for x in range(W):
            if px2[x, y][3] == 0:
                px2[x, y] = (0, 0, 0, 0)
    rgba.save(out_webp, "WEBP", quality=84, method=4)


def main():
    for sub in ("top", "mid", "outer", "bottom", "shoe"):
        os.makedirs(os.path.join(DOLL_DIR, sub), exist_ok=True)

    # Remove stale b3-19 from top/ since it now lives in mid/ (Capa 2)
    stale_hoodie_top = os.path.join(DOLL_DIR, "top", "b3-19.webp")
    if os.path.exists(stale_hoodie_top):
        os.remove(stale_hoodie_top)

    ref_img = (
        Image.open(os.path.join(TRYON_DIR, "chukka-0.jpg"))
        .convert("RGB")
        .resize((W, H), Image.Resampling.LANCZOS)
    )
    face_box = (int(W * 0.42), int(H * 0.05), int(W * 0.58), int(H * 0.18))
    ref_face = ref_img.crop(face_box)

    manifest: dict[str, dict[str, str]] = {
        "top": {},
        "mid": {},
        "outer": {},
        "bottom": {},
        "shoe": {},
    }

    for gid, src in TOP_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing top source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "top", f"{gid}.webp")
        build_top_layer(aligned, out, gid)
        manifest["top"][gid] = f"/images/doll/top/{gid}.webp"
        print(f"✓ top/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in MID_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing mid source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "mid", f"{gid}.webp")
        build_open_layer(aligned, out)
        manifest["mid"][gid] = f"/images/doll/mid/{gid}.webp"
        print(f"✓ mid/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in OUTER_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing outer source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "outer", f"{gid}.webp")
        build_open_layer(aligned, out)
        manifest["outer"][gid] = f"/images/doll/outer/{gid}.webp"
        print(f"✓ outer/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in BOTTOM_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing bottom source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "bottom", f"{gid}.jpg")
        aligned.save(out, "JPEG", quality=86, optimize=True)
        manifest["bottom"][gid] = f"/images/doll/bottom/{gid}.jpg"
        print(f"✓ bottom/{gid}.jpg ({os.path.getsize(out)//1024} KB)")

    for gid, src in SHOE_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing shoe source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "shoe", f"{gid}.webp")
        build_shoe_layer(aligned, out)
        manifest["shoe"][gid] = f"/images/doll/shoe/{gid}.webp"
        print(f"✓ shoe/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")

    t_n = len(manifest["top"])
    m_n = len(manifest["mid"]) + 1  # +1 for "no mid layer"
    o_n = len(manifest["outer"]) + 1  # +1 for "no outer layer"
    b_n = len(manifest["bottom"])
    s_n = len(manifest["shoe"])
    total = t_n * m_n * o_n * b_n * s_n
    print(
        f"\n✅ O(N) 3-Layer Doll Ready: {t_n} Capa 1 × {m_n} Capa 2 × {o_n} Capa 3 × {b_n} Pantalones × {s_n} Zapatos = {total} combinaciones fotográficas!"
    )


if __name__ == "__main__":
    main()
