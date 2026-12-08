#!/usr/bin/env python3
"""
Builds spotless, hole-filled, connected-component 3-zone garment masks
(R=Top, G=Bottom, B=Footwear) for all 4 photorealistic 360-degree studio angles
(chukka-0/90/180/270.jpg).
"""
import os
from collections import deque
from PIL import Image, ImageFilter

ROOT = "/home/antigravity/alvaroaubele/Closet"
TRYON_DIR = os.path.join(ROOT, "public", "images", "tryon")
MASK_DIR = os.path.join(TRYON_DIR, "masks")
os.makedirs(MASK_DIR, exist_ok=True)


def keep_largest_components(mask_img: Image.Image, max_components: int = 1, min_area: int = 300) -> Image.Image:
    w, h = mask_img.size
    px = mask_img.load()
    visited = [[False] * w for _ in range(h)]
    components = []

    for y in range(h):
        for x in range(w):
            if px[x, y] > 127 and not visited[y][x]:
                q = deque([(x, y)])
                visited[y][x] = True
                pts = []
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and px[nx, ny] > 127:
                            visited[ny][nx] = True
                            q.append((nx, ny))
                if len(pts) >= min_area:
                    components.append(pts)

    components.sort(key=len, reverse=True)
    out = Image.new("L", (w, h), 0)
    opx = out.load()
    for comp in components[:max_components]:
        for x, y in comp:
            opx[x, y] = 255
    return out


def fill_internal_holes(mask_img: Image.Image) -> Image.Image:
    w, h = mask_img.size
    px = mask_img.load()
    outside = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if px[x, y] < 128:
                outside[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if px[x, y] < 128 and not outside[y][x]:
                outside[y][x] = True
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not outside[ny][nx] and px[nx, ny] < 128:
                outside[ny][nx] = True
                q.append((nx, ny))
    out = Image.new("L", (w, h), 0)
    opx = out.load()
    for y in range(h):
        for x in range(w):
            if not outside[y][x]:
                opx[x, y] = 255
    return out


def build_mask_for_angle(filename: str):
    src = os.path.join(TRYON_DIR, filename)
    img = Image.open(src).convert("RGB")
    img.thumbnail((768, 1024), Image.Resampling.LANCZOS)
    w, h = img.size
    px = img.load()

    top_m = Image.new("L", (w, h), 0)
    bot_m = Image.new("L", (w, h), 0)
    shoe_m = Image.new("L", (w, h), 0)
    tpx, bpx, spx = top_m.load(), bot_m.load(), shoe_m.load()

    bg_samples = [px[10, 10], px[w - 11, 10], px[10, int(h * 0.4)], px[w - 11, int(h * 0.4)]]
    bg_r = sum(c[0] for c in bg_samples) / 4
    bg_g = sum(c[1] for c in bg_samples) / 4
    bg_b = sum(c[2] for c in bg_samples) / 4

    is_front_or_back = filename in ("chukka-0.jpg", "chukka-180.jpg")

    for y in range(h):
        yn = y / h
        for x in range(w):
            xn = x / w
            if xn < 0.24 or xn > 0.76:
                continue

            r, g, b = px[x, y]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            sat = max(r, g, b) - min(r, g, b)
            bg_dist = abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)

            # 1. TOP ZONE (Black cotton t-shirt)
            if 0.175 <= yn <= 0.515 and lum < 74 and sat < 38:
                tpx[x, y] = 255

            # 2. BOTTOM ZONE (Sand-beige chinos, excluding hands on outer sides)
            elif 0.485 <= yn <= 0.892:
                # Exclude warm reddish skin tones of hands on outer edges of hips
                is_hand_zone = is_front_or_back and yn < 0.585 and (xn < 0.375 or xn > 0.625)
                is_skin = (r - g) > 21 and (g - b) > 12
                is_warm_chino = (r >= g >= b) and (r - b >= 14) and (r - b <= 74) and not (is_hand_zone and is_skin)
                if is_warm_chino and 75 <= lum <= 222 and bg_dist > 26:
                    bpx[x, y] = 255

            # 3. FOOTWEAR ZONE (Dark espresso chukka boots)
            if 0.865 <= yn <= 0.968 and lum < 108 and bg_dist > 90:
                spx[x, y] = 255

    # Clean connected components + fill internal highlights/holes
    top_m = fill_internal_holes(keep_largest_components(top_m.filter(ImageFilter.MedianFilter(5)), max_components=1, min_area=1500))
    # Slightly expand top mask by 1px to eliminate dark fringe on light shirts
    top_m = top_m.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2))

    bot_m = fill_internal_holes(keep_largest_components(bot_m.filter(ImageFilter.MedianFilter(5)), max_components=2, min_area=1500))
    bot_m = bot_m.filter(ImageFilter.GaussianBlur(1.2))

    shoe_m = fill_internal_holes(keep_largest_components(shoe_m.filter(ImageFilter.MedianFilter(3)), max_components=2, min_area=250))
    shoe_m = shoe_m.filter(ImageFilter.GaussianBlur(1.0))

    merged = Image.merge("RGB", (top_m, bot_m, shoe_m))
    stem = os.path.splitext(filename)[0]
    out_path = os.path.join(MASK_DIR, f"{stem}-mask.png")
    merged.save(out_path, "PNG", optimize=True)
    print(f"Generated clean mask: {out_path} ({os.path.getsize(out_path)//1024} KB)")


def main():
    for fname in ("chukka-0.jpg", "chukka-90.jpg", "chukka-180.jpg", "chukka-270.jpg"):
        build_mask_for_angle(fname)


if __name__ == "__main__":
    main()
