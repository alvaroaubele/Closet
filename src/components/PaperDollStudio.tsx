"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCw } from "lucide-react";
import type { Garment } from "@/lib/schema";

interface PaperDollStudioProps {
  top: Garment | null;
  bottom: Garment | null;
  shoe: Garment | null;
  heightCm: number;
  weightKg: number;
}

const ANGLES = [
  {
    deg: 0,
    label: "Frente 0°",
    base: "/images/tryon/chukka-0.jpg",
    mask: "/images/tryon/masks/chukka-0-mask.png",
  },
  {
    deg: 90,
    label: "Perfil Der. 90°",
    base: "/images/tryon/chukka-90.jpg",
    mask: "/images/tryon/masks/chukka-90-mask.png",
  },
  {
    deg: 180,
    label: "Espalda 180°",
    base: "/images/tryon/chukka-180.jpg",
    mask: "/images/tryon/masks/chukka-180-mask.png",
  },
  {
    deg: 270,
    label: "Perfil Izq. 270°",
    base: "/images/tryon/chukka-270.jpg",
    mask: "/images/tryon/masks/chukka-270-mask.png",
  },
] as const;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [40, 40, 40];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function recolorPixel(
  r: number,
  g: number,
  b: number,
  tr: number,
  tg: number,
  tb: number,
  refLum: number,
  contrast: number
): [number, number, number] {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const rel = (lum - refLum) / Math.max(20, refLum);
  const shade = Math.max(0.36, Math.min(1.36, 1.0 + rel * contrast));
  return [
    Math.max(0, Math.min(255, Math.round(tr * shade))),
    Math.max(0, Math.min(255, Math.round(tg * shade))),
    Math.max(0, Math.min(255, Math.round(tb * shade))),
  ];
}

interface CachedAngleData {
  width: number;
  height: number;
  basePixels: Uint8ClampedArray;
  maskPixels: Uint8ClampedArray;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function PaperDollStudio({
  top,
  bottom,
  shoe,
  heightCm,
  weightKg,
}: PaperDollStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cacheRef = useRef<Map<number, CachedAngleData>>(new Map());
  const [angleIdx, setAngleIdx] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [readyVersion, setReadyVersion] = useState(0);
  const dragStartX = useRef<number | null>(null);

  // Preload canonical studio plates + masks
  useEffect(() => {
    let cancelled = false;
    async function ensureAngleLoaded(idx: number) {
      if (cacheRef.current.has(idx)) return;
      const spec = ANGLES[idx];
      try {
        const [baseImg, maskImg] = await Promise.all([
          loadImage(spec.base),
          loadImage(spec.mask),
        ]);
        if (cancelled) return;
        const w = maskImg.naturalWidth || 768;
        const h = maskImg.naturalHeight || 1024;

        const bCanvas = document.createElement("canvas");
        bCanvas.width = w;
        bCanvas.height = h;
        const bCtx = bCanvas.getContext("2d", { willReadFrequently: true });
        if (!bCtx) return;
        bCtx.drawImage(baseImg, 0, 0, w, h);

        const mCanvas = document.createElement("canvas");
        mCanvas.width = w;
        mCanvas.height = h;
        const mCtx = mCanvas.getContext("2d", { willReadFrequently: true });
        if (!mCtx) return;
        mCtx.drawImage(maskImg, 0, 0, w, h);

        cacheRef.current.set(idx, {
          width: w,
          height: h,
          basePixels: bCtx.getImageData(0, 0, w, h).data,
          maskPixels: mCtx.getImageData(0, 0, w, h).data,
        });
        setReadyVersion((v) => v + 1);
      } catch {
        // ignore transient load failure
      }
    }

    ensureAngleLoaded(angleIdx).then(() => {
      [0, 1, 2, 3].forEach((i) => {
        if (i !== angleIdx) void ensureAngleLoaded(i);
      });
    });

    return () => {
      cancelled = true;
    };
  }, [angleIdx]);

  useEffect(() => {
    if (!autoRotate) return;
    const timer = setInterval(() => {
      setAngleIdx((prev) => (prev + 1) % ANGLES.length);
    }, 1050);
    return () => clearInterval(timer);
  }, [autoRotate]);

  // Composite Top + Bottom + Footwear onto frozen canonical 360° studio figure (0 ms, zero API calls)
  useEffect(() => {
    const canvas = canvasRef.current;
    const cached = cacheRef.current.get(angleIdx);
    if (!canvas || !cached) return;

    const { width, height, basePixels, maskPixels } = cached;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const out = ctx.createImageData(width, height);
    const dst = out.data;

    const isNativeTop = !top || top.id === "b1-08";
    const isNativeBot = !bottom || bottom.id === "b1-10";
    const isNativeShoe = !shoe || shoe.id === "b2-01";

    const [tr, tg, tb] = hexToRgb(top?.colorHex || "#1B1B1D");
    const [br, bg, bb] = hexToRgb(bottom?.colorHex || "#A9947E");
    const [sr, sg, sb] = hexToRgb(shoe?.colorHex || "#4A372E");

    const topTargetLum = 0.299 * tr + 0.587 * tg + 0.114 * tb;
    const topContrast = topTargetLum > 170 ? 0.28 : topTargetLum > 90 ? 0.36 : 0.65;
    const shoeTargetLum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
    const shoeContrast = shoeTargetLum > 160 ? 0.32 : 0.72;

    const len = basePixels.length;
    for (let i = 0; i < len; i += 4) {
      const r = basePixels[i];
      const g = basePixels[i + 1];
      const b = basePixels[i + 2];

      const mt = maskPixels[i];
      const mb = maskPixels[i + 1];
      const ms = maskPixels[i + 2];

      let nr = r;
      let ng = g;
      let nb = b;

      if (!isNativeTop && mt > 8) {
        const a = mt / 255;
        const [cr, cg, cb] = recolorPixel(r, g, b, tr, tg, tb, 26, topContrast);
        nr = Math.round(r * (1 - a) + cr * a);
        ng = Math.round(g * (1 - a) + cg * a);
        nb = Math.round(b * (1 - a) + cb * a);
      } else if (!isNativeBot && mb > 8) {
        const a = mb / 255;
        const [cr, cg, cb] = recolorPixel(r, g, b, br, bg, bb, 175, 0.92);
        nr = Math.round(r * (1 - a) + cr * a);
        ng = Math.round(g * (1 - a) + cg * a);
        nb = Math.round(b * (1 - a) + cb * a);
      } else if (!isNativeShoe && ms > 8) {
        const a = ms / 255;
        const [cr, cg, cb] = recolorPixel(r, g, b, sr, sg, sb, 52, shoeContrast);
        nr = Math.round(r * (1 - a) + cr * a);
        ng = Math.round(g * (1 - a) + cg * a);
        nb = Math.round(b * (1 - a) + cb * a);
      }

      dst[i] = nr;
      dst[i + 1] = ng;
      dst[i + 2] = nb;
      dst[i + 3] = 255;
    }

    ctx.putImageData(out, 0, 0);
  }, [angleIdx, top, bottom, shoe, readyVersion]);

  function handlePointerDown(e: React.PointerEvent) {
    dragStartX.current = e.clientX;
    setAutoRotate(false);
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (dragStartX.current === null) return;
    const dx = e.clientX - dragStartX.current;
    if (Math.abs(dx) >= 48) {
      setAngleIdx((prev) =>
        dx > 0
          ? (prev + 1) % ANGLES.length
          : (prev - 1 + ANGLES.length) % ANGLES.length
      );
      dragStartX.current = e.clientX;
    }
  }

  function handlePointerUp() {
    dragStartX.current = null;
  }

  const activeSpec = ANGLES[angleIdx];

  return (
    <div className="space-y-3">
      {/* Full Head-to-Shoes Stage (object-contain guarantees zero cropping of legs/shoes) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative aspect-[3/4] w-full rounded-sm overflow-hidden border border-[#E5DFD5] bg-[#F4F1EB] cursor-grab active:cursor-grabbing select-none"
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-contain object-center"
        />

        <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-1.5">
          <span className="px-2.5 py-1 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
            {activeSpec.label} · Rostro Fijo
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setAutoRotate((v) => !v);
          }}
          className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FDFCFA]/92 hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-[10px] font-technical rounded-sm transition-colors"
        >
          {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {autoRotate ? "Pausar" : "360°"}
        </button>

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between px-2.5 py-1 bg-[#FDFCFA]/88 backdrop-blur-sm border border-[#E3DDD3] rounded-sm">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-technical text-[#6B655D]">
            <RotateCw className="w-3 h-3" /> {heightCm} cm · {weightKg} kg
          </span>
          <div className="flex items-center gap-1">
            {[top, bottom, shoe].map((g, idx) =>
              g ? (
                <span
                  key={idx}
                  className="w-2.5 h-2.5 rounded-full border border-[#CFC8BC]"
                  style={{ backgroundColor: g.colorHex }}
                  title={g.name}
                />
              ) : null
            )}
          </div>
        </div>
      </div>

      {/* 360° Angle Pills */}
      <div className="grid grid-cols-4 gap-1.5">
        {ANGLES.map((ang, idx) => (
          <button
            key={ang.deg}
            type="button"
            onClick={() => {
              setAutoRotate(false);
              setAngleIdx(idx);
            }}
            className={`py-1.5 text-[10px] font-technical rounded-sm border transition-colors ${
              angleIdx === idx
                ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                : "bg-[#F6F3EC] text-[#6B655D] border-[#DDD7CD] hover:text-[#141311]"
            }`}
          >
            {ang.label}
          </button>
        ))}
      </div>
    </div>
  );
}
