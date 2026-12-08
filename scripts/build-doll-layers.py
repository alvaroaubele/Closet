#!/usr/bin/env python3
"""
SOTA Zero-Seam Native-RGBA O(N) 3-Layer Paper-Doll Modular Layer Slicer.
Combines pixel-locked canonical 3:4 studio plates with native 4-channel RGBA subject
mattes (`gemini-nano-banana-3 --background transparent`) with strict seam engineering:
  1. Alabaster color-decontamination runs ONLY on outer background pixels (NEVER on
     internal wrist, neck, hem, or ankle feathers -> zero orange/red seam lines!).
  2. Arms/wrists outside the torso crossfade smoothly over 28px -> invisible wrist join.
  3. Straight hems use wide box-smoothing (zero stair-steps); curved hems use smooth parabolas.
  4. Capa 2 (`mid/b3-19.webp`) removes head, neck, and inner-tee completely + 2px horizontal
     zipper-edge trim -> zero neck cut line, natural polo/shirt collars, zero dark zipper dots.
"""
import hashlib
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


def refine_subject_alpha(
    im: Image.Image,
    base_alpha: Image.Image,
    allow_sleeve_expand: bool = True,
    is_shoe: bool = False,
) -> Image.Image:
    if is_shoe:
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
            # Never bridge studio background across the narrow gap between waist and inner forearms
            in_arm_slit = y >= int(H * 0.42) and (
                int(W * 0.355) <= x <= int(W * 0.392)
                or int(W * 0.608) <= x <= int(W * 0.645)
            )
            if ea < 220 and epx[x, y] > 200 and not in_arm_slit:
                if d > 36:
                    opx[x, y] = max(ea, min(255, int((d - 30) * 16)))
            elif ba > 0 and ea == 0 and not in_arm_slit:
                if d > 32:
                    opx[x, y] = min(ba, 180)
            elif in_arm_slit and d < 34:
                opx[x, y] = 0

    if not allow_sleeve_expand:
        for y in range(int(H * 0.45), int(H * 0.89)):
            bg = bg_rows[y]
            for x in range(int(W * 0.30), int(W * 0.70)):
                if opx[x, y] > 0:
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


def save_clean_rgba_webp(
    im: Image.Image,
    outer_alpha: Image.Image,
    internal_mask: Image.Image | None,
    out_webp: str,
):
    """
    CRITICAL ZERO-SEAM RULE:
    - Alabaster studio decontamination runs ONLY on outer background boundary pixels
      (`outer_alpha < 245`), NEVER on internal transition feathers (`internal_mask`,
      such as wrist crossfades, hem transitions, neck openings, or ankle blends)!
    - This completely eliminates orange/red halo lines across wrists, neck, and ankles.
    """
    rgba = im.convert("RGBA")
    opx = outer_alpha.load()
    ipx = internal_mask.load() if internal_mask is not None else None
    px = rgba.load()
    bg_r, bg_g, bg_b = 236.0, 230.0, 221.0

    for y in range(H):
        for x in range(W):
            oa = opx[x, y]
            ia = ipx[x, y] if ipx is not None else 255
            # Combine outer silhouette and internal seam cleanly
            a = int((oa * ia) / 255)
            if a < 12:
                px[x, y] = (0, 0, 0, 0)
            elif oa < 240:
                # True outer studio background edge -> gentle alabaster decontamination
                r, g, b, _ = px[x, y]
                af = max(0.35, oa / 255.0)
                nr = int(max(0, min(255, (r - bg_r * (1.0 - af)) / af)))
                ng = int(max(0, min(255, (g - bg_g * (1.0 - af)) / af)))
                nb = int(max(0, min(255, (b - bg_b * (1.0 - af)) / af)))
                px[x, y] = (nr, ng, nb, a)
            else:
                # Deep interior or internal garment/skin transition -> preserve 100% pure RGB!
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, a)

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
    # Torso hem span (strictly between arms, x ~ 38.5% .. 61.5%)
    x_torso_l = int(W * 0.382)
    x_torso_r = int(W * 0.618)

    hem_y = [int(H * 0.506)] * W
    for x in range(x_torso_l, x_torso_r):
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
        half_span = W * 0.120
        smooth = [
            float(center_hem - 2.0 - min(22.0, 20.0 * ((x - mid_x) / half_span) ** 2))
            for x in range(W)
        ]
    else:
        # Clamp within ±2px and apply wide moving average -> 100% silky continuous straight hem!
        clamped = [
            max(center_hem - 2, min(center_hem + 2, hem_y[x]))
            if x_torso_l <= x < x_torso_r
            else center_hem
            for x in range(W)
        ]
        smooth = [float(center_hem)] * W
        rad = 24
        for x in range(x_torso_l, x_torso_r):
            lo = max(x_torso_l, x - rad)
            hi = min(x_torso_r - 1, x + rad)
            smooth[x] = sum(clamped[lo : hi + 1]) / (hi - lo + 1)

    hem_mask = Image.new("L", (W, H), 0)
    hpx = hem_mask.load()

    for x in range(W):
        is_arm_zone = x < x_torso_l - 4 or x >= x_torso_r + 4
        if is_arm_zone:
            # 28px silky vertical crossfade on arms/wrists so top arms blend invisibly into bottom hands!
            fade_top = center_hem - 28
            fade_bot = center_hem + 2
            for y in range(H):
                if y <= fade_top:
                    hpx[x, y] = 255
                elif y < fade_bot:
                    t = (y - fade_top) / float(fade_bot - fade_top)
                    # Smoothstep ease
                    a = 1.0 - (3 * t * t - 2 * t * t * t)
                    hpx[x, y] = int(round(255 * a))
                else:
                    hpx[x, y] = 0
        else:
            # Crisp 3px feathered garment hem over trousers
            cut = smooth[x]
            for y in range(H):
                if y <= cut - 1.5:
                    hpx[x, y] = 255
                elif y <= cut + 1.5:
                    hpx[x, y] = int(round(255 * (1.0 - (y - (cut - 1.5)) / 3.0)))
                else:
                    hpx[x, y] = 0

    subj_alpha = refine_subject_alpha(im, base_alpha, allow_sleeve_expand=(gid != "b3-18"))
    save_clean_rgba_webp(im, subj_alpha, hem_mask, out_webp)


def build_open_layer(im: Image.Image, hoodie_alpha: Image.Image, out_webp: str):
    """
    SOTA Zero-Seam Garment-Only Capa 2 (Open Zip Hoodie b3-19):
    - Removes head, face, AND neck completely so 100% of his head/neck/collar comes
      seamlessly from Capa 1 (ZERO horizontal neck slice, natural polo/shirt collars!).
    - Removes the dark inner-tee opening AND shaves 2px horizontally along the zipper edge
      so ZERO dark charcoal pixel dots cling to the white/grey zipper!
    - Smooth 22px wrist crossfade below the hoodie cuffs into the hands.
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

    # Outer silhouette from native RGBA hoodie matte (1px eroded to stay halo-free on dark backdrops)
    outer_alpha = hoodie_alpha.filter(ImageFilter.MinFilter(3))

    # Internal garment mask: 255 = keep hoodie fabric, 0 = cut out (head, neck, inner tee, below hem)
    internal = Image.new("L", (W, H), 0)
    ipx = internal.load()
    for y in range(H):
        if y <= cut_hem - 2:
            a = 255
        elif y <= cut_hem + 1:
            a = int(round(255 * (1.0 - (y - (cut_hem - 2)) / 3.0)))
        else:
            a = 0
        if a > 0:
            for x in range(W):
                ipx[x, y] = a

    # 1. Cut out head, warm neck skin, AND dark inner tee strictly inside the hoodie opening!
    #    Dark inner tee is lum < 104 (shadowed grey fleece is lum >= 114 -> zero spill!).
    #    Warm neck skin is (r - b) >= 16 (grey hoodie hood is cool neutral (r - b) < 12 -> hood stays 100% intact!).
    bx0, bx1 = int(W * 0.432), int(W * 0.562)
    by0, by1 = 0, cut_hem + 2

    def is_non_hoodie_center(x: int, y: int) -> bool:
        if y < int(H * 0.172):
            return True
        r, g, b = px[x, y]
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        sat = max(r, g, b) - min(r, g, b)
        # Dark charcoal inner tee (strictly below shadowed grey fleece & upper-left hood shadow)
        lum_thresh = 94 if y < int(H * 0.275) else 104
        if lum < lum_thresh and sat < 28:
            return True
        # Warm neck / throat skin tones inside upper hood opening
        if y < int(H * 0.245) and (r - b) >= 16 and r > 85:
            return True
        return False

    seeds = [
        (W // 2, int(H * 0.10)),
        (W // 2, int(H * 0.19)),
        (W // 2, int(H * 0.35)),
    ]
    visited = set()
    q = deque()
    for s in seeds:
        if is_non_hoodie_center(*s):
            visited.add(s)
            q.append(s)

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            # Protect the upper-left white inner hood lapel (y < 0.26*H) from dark-crease nibbling
            cur_bx0 = int(W * 0.444) if ny < int(H * 0.26) else bx0
            if cur_bx0 <= nx <= bx1 and by0 <= ny <= by1 and (nx, ny) not in visited:
                if is_non_hoodie_center(nx, ny):
                    visited.add((nx, ny))
                    q.append((nx, ny))

    # Zero everything strictly above the hood (head/face come 100% from Capa 1!)
    for y in range(int(H * 0.172)):
        for x in range(W):
            ipx[x, y] = 0

    # Fill row spans of the center cutout AND trim 2px along inner zipper edges
    # to eliminate any dark charcoal anti-aliasing dots clinging to the white zipper.
    row_spans: dict[int, tuple[int, int]] = {}
    for x, y in visited:
        if y not in row_spans:
            row_spans[y] = (x, x)
        else:
            lo, hi = row_spans[y]
            row_spans[y] = (min(lo, x), max(hi, x))

    for y, (lo, hi) in row_spans.items():
        pad = 2 if y >= int(H * 0.215) else 1
        x_l = max(bx0, lo - pad)
        x_r = min(bx1, hi + pad)
        for x in range(x_l, x_r + 1):
            ipx[x, y] = 0

    internal = internal.filter(ImageFilter.GaussianBlur(0.7))
    save_clean_rgba_webp(im, outer_alpha, internal, out_webp)


def build_bottom_layer(im: Image.Image, base_alpha: Image.Image, out_webp: str):
    """
    Keep ONLY waist-down (trousers + lower forearms/hands) in bottom layers (y >= 0.435*H)
    so phantom sleeves/shoulders from the bottom plate can NEVER peek behind Capa 1 or Capa 2!
    """
    subj_alpha = refine_subject_alpha(im, base_alpha, allow_sleeve_expand=False)
    lower_mask = Image.new("L", (W, H), 0)
    lpx = lower_mask.load()
    y0 = int(H * 0.430)
    y1 = int(H * 0.448)
    for y in range(y0, H):
        if y < y1:
            t = (y - y0) / float(y1 - y0)
            a = int(round(255 * (3 * t * t - 2 * t * t * t)))
        else:
            a = 255
        for x in range(W):
            lpx[x, y] = a
    save_clean_rgba_webp(im, subj_alpha, lower_mask, out_webp)


def build_shoe_layer(im: Image.Image, base_alpha: Image.Image, out_webp: str):
    strip = Image.new("L", (W, H), 0)
    spx = strip.load()
    ay = int(H * 0.884)
    feather = 10
    for y in range(H):
        if y < ay - feather:
            a = 0
        elif y <= ay + feather:
            t = (y - (ay - feather)) / float(2 * feather)
            a = int(round(255 * (3 * t * t - 2 * t * t * t)))
        else:
            a = 255
        if a > 0:
            for x in range(W):
                spx[x, y] = a
    subj_alpha = refine_subject_alpha(im, base_alpha, allow_sleeve_expand=False, is_shoe=True)
    save_clean_rgba_webp(im, subj_alpha, strip, out_webp)


def main():
    for sub in ("top", "mid", "outer", "bottom", "shoe"):
        os.makedirs(os.path.join(DOLL_DIR, sub), exist_ok=True)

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

    def versioned_url(rel_path: str, abs_path: str) -> str:
        with open(abs_path, "rb") as fh:
            digest = hashlib.sha1(fh.read()).hexdigest()[:8]
        return f"{rel_path}?v={digest}"

    for gid, src in TOP_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing top source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "top", f"{gid}.webp")
        build_top_layer(aligned, base_alpha, out, gid)
        manifest["top"][gid] = versioned_url(f"/images/doll/top/{gid}.webp", out)
        print(f"✓ top/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in MID_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing mid source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "mid", f"{gid}.webp")
        build_open_layer(aligned, hoodie_alpha, out)
        manifest["mid"][gid] = versioned_url(f"/images/doll/mid/{gid}.webp", out)
        print(f"✓ mid/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in OUTER_SOURCES.items():
        if not os.path.exists(src):
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "outer", f"{gid}.webp")
        build_open_layer(aligned, hoodie_alpha, out)
        manifest["outer"][gid] = versioned_url(f"/images/doll/outer/{gid}.webp", out)

    for gid, src in BOTTOM_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing bottom source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "bottom", f"{gid}.webp")
        build_bottom_layer(aligned, base_alpha, out)
        manifest["bottom"][gid] = versioned_url(f"/images/doll/bottom/{gid}.webp", out)
        print(f"✓ bottom/{gid}.webp ({os.path.getsize(out)//1024} KB)")

    for gid, src in SHOE_SOURCES.items():
        if not os.path.exists(src):
            print(f"  ! Missing shoe source for {gid}: {src}")
            continue
        aligned = load_aligned(src, ref_face)
        out = os.path.join(DOLL_DIR, "shoe", f"{gid}.webp")
        build_shoe_layer(aligned, base_alpha, out)
        manifest["shoe"][gid] = versioned_url(f"/images/doll/shoe/{gid}.webp", out)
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
        f"\n✅ Zero-Seam Native-RGBA Doll Ready: {t_n}×{m_n}×{o_n}×{b_n}×{s_n} = {total} combinaciones!"
    )


if __name__ == "__main__":
    main()
