#!/usr/bin/env python3
"""
SOTA Native-RGBA O(N) 3-Layer Paper-Doll Modular Layer Slicer for Closet Atelier.
Combines pixel-locked canonical 3:4 studio plates with native 4-channel RGBA subject
mattes extracted via `gemini-nano-banana-3 --background transparent` so EVERY layer
is a true transparent RGBA WebP cutout (zero baked studio wall, zero halo even on
dark evening architectural backdrops):
  - public/images/doll/bottom/<id>.webp  (z-0:  RGBA trousers + legs + hands)
  - public/images/doll/shoe/<id>.webp    (z-10: RGBA ankle-to-floor footwear)
  - public/images/doll/top/<id>.webp     (z-20: Capa 1 Base — RGBA head-to-hem top)
  - public/images/doll/mid/<id>.webp     (z-30: Capa 2 Mid-Layer — RGBA open hoodie/sweater)
  - public/images/doll/outer/<id>.webp   (z-40: Capa 3 Outer Jacket/Blazer/Coat — Batch 4+)
Writes data/doll-layers.json for 0ms client-side Z-order stacking over any 2.5D scene.
"""
import json
import math
import os
from collections import deque
from PIL import Image, ImageChops, ImageFilter, ImageStat

ROOT = "/home/antigravity/alvaroaubele/Closet"
TRYON_DIR = os.path.join(ROOT, "public", "images", "tryon")
PLATES_DIR = os.path.join(TRYON_DIR, "plates")
MASKS_DIR = os.path.join(TRYON_DIR, "masks")
DOLL_DIR = os.path.join(ROOT, "public", "images", "doll")
OUT_JSON = os.path.join(ROOT, "data", "doll-layers.json")

W, H = 768, 1024

TOP_SOURCES = {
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

CURVED_HEM_IDS = {"b3-16", "b3-17"}

MID_SOURCES = {
    "b3-19": os.path.join(TRYON_DIR, "hoodie-charcoal-superstar.jpg"),
}

OUTER_SOURCES: dict[str, str] = {}

BOTTOM_SOURCES = {
    "b1-10": os.path.join(TRYON_DIR, "white-beige-nautico.jpg"),
    "b1-09": os.path.join(TRYON_DIR, "white-slate-chukka.jpg"),
    "b3-02": os.path.join(TRYON_DIR, "polo-white-linen-nautico.jpg"),
    "b3-05": os.path.join(TRYON_DIR, "polo-white-linen-nautico.jpg"),
    "b3-04": os.path.join(PLATES_DIR, "bottom-b3-04.jpg"),
    "b3-06": os.path.join(PLATES_DIR, "bottom-b3-06.jpg"),
    "b3-11": os.path.join(PLATES_DIR, "bottom-b3-11.jpg"),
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


def refine_subject_alpha(im: Image.Image, base_alpha: Image.Image, allow_sleeve_expand: bool = True, is_shoe: bool = False) -> Image.Image:
    """
    Combines pixel-locked native RGBA subject matte from gemini-nano-banana-3 with
    strict edge discipline: preserves solid white sneakers, prevents alabaster fringe
    on dark evening scenes, and expands gently only for genuinely wider relaxed garments.
    """
    if is_shoe:
        # Preserve native RGBA silhouette cleanly for all shoes (including white Superstar sneakers)
        return base_alpha.filter(ImageFilter.MinFilter(3))

    px = im.load()
    bg_rows = []
    for y in range(H):
        ls = [px[x, y] for x in (16, 48, 88, W - 89, W - 49, W - 17)]
        bg_rows.append(tuple(sum(c[i] for c in ls) / len(ls) for i in range(3)))

    envelope = base_alpha.filter(ImageFilter.MaxFilter(11))
    eroded = base_alpha.filter(ImageFilter.MinFilter(3))
    bpx = base_alpha.load()
    erpx = eroded.load()
    epx = envelope.load()

    out = eroded.copy()
    opx = out.load()

    y_min = int(H * 0.21) if allow_sleeve_expand else int(H * 0.45)
    y_max = int(H * 0.89)
    for y in range(y_min, y_max):
        bg = bg_rows[y]
        for x in range(int(W * 0.30), int(W * 0.70)):
            ea = erpx[x, y]
            ba = bpx[x, y]
            d = color_dist(px[x, y], bg)
            if ea < 220 and epx[x, y] > 200:
                if d > 36:
                    opx[x, y] = max(ea, min(255, int((d - 30) * 16)))
            elif ba > 0 and ea == 0:
                if d > 32:
                    opx[x, y] = min(ba, 180)

    if not allow_sleeve_expand:
        # Clean inward trim (up to 10px) along narrower trouser legs so zero alabaster rim shows on dark scenes
        for y in range(int(H * 0.45), int(H * 0.89)):
            bg = bg_rows[y]
            for x in range(int(W * 0.30), int(W * 0.70)):
                if opx[x, y] > 0:
                    # Check if within 10px of exterior alpha==0 horizontally
                    near_edge = False
                    for step in range(1, 11):
                        if (x - step >= 0 and erpx[x - step, y] == 0) or (
                            x + step < W and erpx[x + step, y] == 0
                        ):
                            near_edge = True
                            break
                    if near_edge and color_dist(px[x, y], bg) < 44:
                        opx[x, y] = 0

    return out.filter(ImageFilter.GaussianBlur(0.45))


def save_clean_rgba_webp(im: Image.Image, alpha: Image.Image, out_webp: str):
    """Zeroes transparent RGB and decontaminates alabaster studio bleed on semi-transparent edges."""
    rgba = im.convert("RGBA")
    apx = alpha.load()
    px = rgba.load()
    bg_r, bg_g, bg_b = 236.0, 230.0, 221.0
    for y in range(H):
        for x in range(W):
            a = apx[x, y]
            if a < 20:
                px[x, y] = (0, 0, 0, 0)
            elif a < 245:
                r, g, b, _ = px[x, y]
                af = max(0.28, a / 255.0)
                # Remove alabaster backdrop color contamination from semi-transparent edge pixels
                nr = int(max(0, min(255, (r - bg_r * (1.0 - af)) / af)))
                ng = int(max(0, min(255, (g - bg_g * (1.0 - af)) / af)))
                nb = int(max(0, min(255, (b - bg_b * (1.0 - af)) / af)))
                px[x, y] = (nr, ng, nb, a)
            else:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 255)
    rgba.save(out_webp, "WEBP", quality=86, method=4)


def build_top_layer(im: Image.Image, base_alpha: Image.Image, out_webp: str, gid: str):
    px = im.load()
    is_curved = gid in CURVED_HEM_IDS

    psamples = [
        px[x, y]
        for y in range(int(H * 0.58), int(H * 0.65), 4)
        for x in range(int(W * 0.41), int(W * 0.59), 4)
    ]
    pant_col = tuple(sum(c[i] for c in psamples) / len(psamples) for i in range(3))

    tsamples = [
        px[x, y]
        for y in range(int(H * 0.40), int(H * 0.47), 4)
        for x in range(int(W * 0.41), int(W * 0.59), 4)
    ]
    top_col = tuple(sum(c[i] for c in tsamples) / len(tsamples) for i in range(3))

    y_start = int(H * 0.46)
    y_end = int(H * 0.55)
    x_left = int(W * 0.345)
    x_right = int(W * 0.655)

    hem_mask = Image.new("L", (W, H), 0)
    hpx = hem_mask.load()
    for y in range(y_start):
        for x in range(W):
            hpx[x, y] = 255

    hem_y = [int(H * 0.506)] * W
    for x in range(x_left, x_right):
        cut = y_start
        streak = 0
        for y in range(y_start, y_end):
            c = px[x, y]
            if color_dist(c, top_col) < color_dist(c, pant_col):
                cut = y
                streak = 0
            else:
                streak += 1
                if streak >= 4:
                    break
        hem_y[x] = cut

    mid_vals = sorted(hem_y[int(W * 0.43) : int(W * 0.57)])
    center_hem = max(506, min(534, mid_vals[len(mid_vals) // 2]))

    if is_curved:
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
                hpx[x, y] = 255
            elif y <= cut + 1:
                hpx[x, y] = int(255 * (1.0 - (y - (cut - 2)) / 3.0))
            else:
                hpx[x, y] = 0

    hem_mask = hem_mask.filter(ImageFilter.GaussianBlur(0.8))
    subj_alpha = refine_subject_alpha(im, base_alpha, allow_sleeve_expand=(gid != "b3-18"))
    # Intersect hem mask with native RGBA subject matte (zero studio wall!)
    final_alpha = ImageChops.darker(hem_mask, subj_alpha)
    save_clean_rgba_webp(im, final_alpha, out_webp)


def build_open_layer(im: Image.Image, hoodie_alpha: Image.Image, out_webp: str):
    """
    SOTA Native-RGBA Capa 2 / Capa 3 open-front overlay:
    - Outer silhouette comes directly from gemini-nano-banana-3 native RGBA matte
      (100% transparent outside the hoodie sleeves & head — works over ANY 2.5D backdrop!).
    - Center chest opening is cleanly punched out via connected-component flood-fill so
      ANY Capa 1 top shines cleanly inside the open zipper/lapels!
    - Below hem is 100% transparent so ANY Bottom & Shoe shine through.
    """
    px = im.load()

    psamples = [
        px[x, y]
        for y in range(int(H * 0.58), int(H * 0.65), 4)
        for x in range(int(W * 0.41), int(W * 0.59), 4)
    ]
    pant_col = tuple(sum(c[i] for c in psamples) / len(psamples) for i in range(3))
    jsamples = [
        px[x, y]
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
            c = px[x, y]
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

    # Start from crisp 1px-eroded native RGBA hoodie silhouette above cut_hem (zero halo on dark scenes)
    alpha = hoodie_alpha.filter(ImageFilter.MinFilter(3))
    apx = alpha.load()
    for y in range(H):
        if y > cut_hem + 1:
            for x in range(W):
                apx[x, y] = 0
        elif y > cut_hem - 2:
            factor = 1.0 - (y - (cut_hem - 2)) / 3.0
            for x in range(W):
                apx[x, y] = int(apx[x, y] * factor)

    # Punch out ONLY the connected dark charcoal inner-tee opening
    bx0, bx1 = int(W * 0.43), int(W * 0.565)
    by0, by1 = int(H * 0.195), cut_hem + 2

    def is_inner_tee(x: int, y: int) -> bool:
        r, g, b = px[x, y]
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        sat = max(r, g, b) - min(r, g, b)
        return lum < 108 and sat < 28

    seed = (W // 2, int(H * 0.35))
    if not is_inner_tee(*seed):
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

    row_spans: dict[int, tuple[int, int]] = {}
    for x, y in visited:
        if y not in row_spans:
            row_spans[y] = (x, x)
        else:
            lo, hi = row_spans[y]
            row_spans[y] = (min(lo, x), max(hi, x))

    for y, (lo, hi) in row_spans.items():
        for x in range(lo, hi + 1):
            if (x, y) in visited or (lo + 2 <= x <= hi - 2):
                apx[x, y] = 0

    alpha = alpha.filter(ImageFilter.GaussianBlur(0.6))
    save_clean_rgba_webp(im, alpha, out_webp)


def build_bottom_layer(im: Image.Image, base_alpha: Image.Image, out_webp: str):
    subj_alpha = refine_subject_alpha(im, base_alpha, allow_sleeve_expand=False)
    save_clean_rgba_webp(im, subj_alpha, out_webp)


def build_shoe_layer(im: Image.Image, base_alpha: Image.Image, out_webp: str):
    strip = Image.new("L", (W, H), 0)
    spx = strip.load()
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
                spx[x, y] = a
    subj_alpha = refine_subject_alpha(im, base_alpha, allow_sleeve_expand=False, is_shoe=True)
    final_alpha = ImageChops.darker(strip, subj_alpha)
    save_clean_rgba_webp(im, final_alpha, out_webp)


def main():
    for sub in ("top", "mid", "outer", "bottom", "shoe"):
        os.makedirs(os.path.join(DOLL_DIR, sub), exist_ok=True)

    # Remove old opaque bottom/*.jpg files now that all bottoms are native RGBA WebP!
    for fn in os.listdir(os.path.join(DOLL_DIR, "bottom")):
        if fn.endswith(".jpg"):
            os.remove(os.path.join(DOLL_DIR, "bottom", fn))

    ref_img = (
        Image.open(os.path.join(TRYON_DIR, "chukka-0.jpg"))
        .convert("RGB")
        .resize((W, H), Image.Resampling.LANCZOS)
    )
    face_box = (int(W * 0.42), int(H * 0.05), int(W * 0.58), int(H * 0.18))
    ref_face = ref_img.crop(face_box)

    base_alpha = (
        Image.open(os.path.join(MASKS_DIR, "base-subject-rgba.png"))
        .convert("RGBA")
        .resize((W, H), Image.Resampling.LANCZOS)
        .split()[3]
    )
    hoodie_alpha = (
        Image.open(os.path.join(MASKS_DIR, "hoodie-subject-rgba.png"))
        .convert("RGBA")
        .resize((W, H), Image.Resampling.LANCZOS)
        .split()[3]
    )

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
        build_top_layer(aligned, base_alpha, out, gid)
        manifest["top"][gid] = f"/images/doll/top/{gid}.webp"
        print(f"✓ top/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in MID_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing mid source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "mid", f"{gid}.webp")
        build_open_layer(aligned, hoodie_alpha, out)
        manifest["mid"][gid] = f"/images/doll/mid/{gid}.webp"
        print(f"✓ mid/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in OUTER_SOURCES.items():
        if not os.path.exists(src):
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "outer", f"{gid}.webp")
        build_open_layer(aligned, hoodie_alpha, out)
        manifest["outer"][gid] = f"/images/doll/outer/{gid}.webp"

    for gid, src in BOTTOM_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing bottom source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "bottom", f"{gid}.webp")
        build_bottom_layer(aligned, base_alpha, out)
        manifest["bottom"][gid] = f"/images/doll/bottom/{gid}.webp"
        print(f"✓ bottom/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in SHOE_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing shoe source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "shoe", f"{gid}.webp")
        build_shoe_layer(aligned, base_alpha, out)
        manifest["shoe"][gid] = f"/images/doll/shoe/{gid}.webp"
        print(f"✓ shoe/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")

    t_n = len(manifest["top"])
    m_n = len(manifest["mid"]) + 1
    o_n = len(manifest["outer"]) + 1
    b_n = len(manifest["bottom"])
    s_n = len(manifest["shoe"])
    total = t_n * m_n * o_n * b_n * s_n
    print(
        f"\n✅ SOTA Native-RGBA O(N) Doll Ready: {t_n} Capa 1 × {m_n} Capa 2 × {o_n} Capa 3 × {b_n} Pantalones × {s_n} Zapatos = {total} combinaciones RGBA transparentes!"
    )


if __name__ == "__main__":
    main()
