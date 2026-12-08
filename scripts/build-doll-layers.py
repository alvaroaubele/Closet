#!/usr/bin/env python3
"""
O(N) Paper-Doll Modular Layer Slicer for Closet Atelier.
Takes canonical 3:4 studio plates (each garment rendered ONCE via gemini-3.1-flash-image)
and slices them into aligned, lightweight 768x1024 modular layers:
  - public/images/doll/bottom/<id>.jpg  (z-0: full canvas with clean trouser waistband & legs)
  - public/images/doll/shoe/<id>.png    (z-10: feathered ankle-to-floor footwear strip)
  - public/images/doll/top/<id>.png     (z-20: head-to-curved-hem top garment layer)
Writes data/doll-layers.json for 0ms client-side Z-order stacking (T x B x S combinations).
"""
import json
import math
import os
from PIL import Image, ImageChops, ImageFilter, ImageStat

ROOT = "/home/antigravity/alvaroaubele/Closet"
TRYON_DIR = os.path.join(ROOT, "public", "images", "tryon")
PLATES_DIR = os.path.join(TRYON_DIR, "plates")
DOLL_DIR = os.path.join(ROOT, "public", "images", "doll")
OUT_JSON = os.path.join(ROOT, "data", "doll-layers.json")

W, H = 768, 1024

# Source canonical studio plate for each garment ID (O(N): 1 plate per garment!)
TOP_SOURCES = {
    "b1-08": os.path.join(TRYON_DIR, "chukka-0.jpg"),
    "b1-05": os.path.join(TRYON_DIR, "white-slate-chukka.jpg"),
    "b1-06": os.path.join(TRYON_DIR, "white-beige-superstar.jpg"),
    "b1-04": os.path.join(TRYON_DIR, "sage-slate-superstar.jpg"),
    "b3-03": os.path.join(TRYON_DIR, "salmon-navy-superstar.jpg"),
    "b3-07": os.path.join(TRYON_DIR, "striped-navy-chukka.jpg"),
    "b3-08": os.path.join(TRYON_DIR, "polo-white-linen-nautico.jpg"),
    "b3-09": os.path.join(PLATES_DIR, "top-b3-09.jpg"),
    "b3-10": os.path.join(PLATES_DIR, "top-b3-10.jpg"),
    "b3-14": os.path.join(TRYON_DIR, "polo-cream-navy-nautico.jpg"),
    "b3-16": os.path.join(TRYON_DIR, "shirt-white-charcoal-derby.jpg"),
    "b3-19": os.path.join(TRYON_DIR, "hoodie-charcoal-superstar.jpg"),
}

BOTTOM_SOURCES = {
    "b1-10": os.path.join(TRYON_DIR, "white-beige-nautico.jpg"),
    "b1-09": os.path.join(TRYON_DIR, "white-slate-chukka.jpg"),
    "b3-02": os.path.join(TRYON_DIR, "polo-white-linen-nautico.jpg"),
    "b3-05": os.path.join(TRYON_DIR, "polo-white-linen-nautico.jpg"),
    "b3-04": os.path.join(PLATES_DIR, "bottom-b3-04.jpg"),
    "b3-06": os.path.join(TRYON_DIR, "polo-cream-navy-nautico.jpg"),
    "b3-11": os.path.join(TRYON_DIR, "striped-navy-chukka.jpg"),
}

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


def build_top_layer(im: Image.Image, out_png: str, is_hoodie: bool = False):
    rgba = im.convert("RGBA")
    px = rgba.load()

    # Sample trouser color in mid-thighs
    psamples = [
        px[x, y][:3]
        for y in range(int(H * 0.58), int(H * 0.65), 4)
        for x in range(int(W * 0.41), int(W * 0.59), 4)
    ]
    pant_col = tuple(sum(c[i] for c in psamples) / len(psamples) for i in range(3))

    # Sample top color (or two colors for open hoodie: jacket side + inner tee center)
    top_colors = []
    if is_hoodie:
        # Left jacket panel & center inner tee
        s1 = [px[x, y][:3] for y in range(int(H * 0.30), int(H * 0.42), 4) for x in range(int(W * 0.37), int(W * 0.44), 4)]
        s2 = [px[x, y][:3] for y in range(int(H * 0.30), int(H * 0.42), 4) for x in range(int(W * 0.47), int(W * 0.53), 4)]
        top_colors.append(tuple(sum(c[i] for c in s1) / len(s1) for i in range(3)))
        top_colors.append(tuple(sum(c[i] for c in s2) / len(s2) for i in range(3)))
    else:
        tsamples = [
            px[x, y][:3]
            for y in range(int(H * 0.28), int(H * 0.40), 4)
            for x in range(int(W * 0.41), int(W * 0.59), 4)
        ]
        top_colors.append(tuple(sum(c[i] for c in tsamples) / len(tsamples) for i in range(3)))

    y_start = int(H * 0.45)
    y_end = int(H * 0.56)
    x_left = int(W * (0.335 if is_hoodie else 0.365))
    x_right = int(W * (0.665 if is_hoodie else 0.635))

    alpha = Image.new("L", (W, H), 0)
    apx = alpha.load()
    for y in range(y_start):
        for x in range(W):
            apx[x, y] = 255

    hem_y = [int(H * 0.495)] * W
    for x in range(x_left, x_right):
        cut = y_start
        streak = 0
        for y in range(y_start, y_end):
            c = px[x, y][:3]
            d_top = min(color_dist(c, tc) for tc in top_colors)
            d_pant = color_dist(c, pant_col)
            if d_top < d_pant:
                cut = y
                streak = 0
            else:
                streak += 1
                if streak >= 4:
                    break
        hem_y[x] = cut

    # Clamp stray hip-edge notches against the garment's true center hem median
    mid_vals = sorted(hem_y[int(W * 0.43) : int(W * 0.57)])
    center_hem = mid_vals[len(mid_vals) // 2]
    max_up = 20 if not is_hoodie else 8
    max_down = 6
    clamped = [
        max(center_hem - max_up, min(center_hem + max_down, hem_y[x]))
        if x_left <= x < x_right
        else center_hem - 4
        for x in range(W)
    ]

    smooth = list(clamped)
    for x in range(x_left, x_right):
        vals = sorted(clamped[max(x_left, min(x_right - 1, x + dx))] for dx in range(-10, 11))
        smooth[x] = vals[len(vals) // 2]

    outer_cut = center_hem - 6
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
    rgba.save(out_png, "WEBP", quality=84, method=4)


def build_shoe_layer(im: Image.Image, out_png: str):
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
    rgba.save(out_png, "WEBP", quality=84, method=4)


def main():
    for sub in ("top", "bottom", "shoe"):
        os.makedirs(os.path.join(DOLL_DIR, sub), exist_ok=True)

    ref_img = Image.open(os.path.join(TRYON_DIR, "chukka-0.jpg")).convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    face_box = (int(W * 0.42), int(H * 0.05), int(W * 0.58), int(H * 0.18))
    ref_face = ref_img.crop(face_box)

    manifest = {"top": {}, "bottom": {}, "shoe": {}}

    for gid, src in TOP_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing top source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "top", f"{gid}.webp")
        build_top_layer(aligned, out, is_hoodie=(gid == "b3-19"))
        manifest["top"][gid] = f"/images/doll/top/{gid}.webp"
        print(f"✓ top/{gid}.webp ({os.path.getsize(out)//1024} KB)")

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

    t_n, b_n, s_n = len(manifest["top"]), len(manifest["bottom"]), len(manifest["shoe"])
    print(f"\n✅ O(N) Doll Layers ready: {t_n} tops × {b_n} bottoms × {s_n} shoes = {t_n * b_n * s_n} photographic outfits!")


if __name__ == "__main__":
    main()
