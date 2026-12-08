"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Pause, Play, RotateCw, Sparkles } from "lucide-react";
import type { Garment } from "@/lib/schema";
import {
  extractGarmentLayerPng,
  getAllCachedLayers,
  saveCachedLayer,
} from "@/lib/layer-cache";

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

const NATIVE_BASE_IDS = new Set(["b1-08", "b1-10", "b2-01"]);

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
  const [cachedLayers, setCachedLayers] = useState<Record<string, string>>({});
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const dragStartX = useRef<number | null>(null);

  // Load persisted IndexedDB garment layers once
  useEffect(() => {
    getAllCachedLayers().then((layers) => {
      setCachedLayers(layers);
    });
  }, []);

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

  const isFront = angleIdx === 0;
  const topLayerUrl = isFront && top ? cachedLayers[top.id] : undefined;
  const bottomLayerUrl = isFront && bottom ? cachedLayers[bottom.id] : undefined;
  const shoeLayerUrl = isFront && shoe ? cachedLayers[shoe.id] : undefined;

  // Render base studio plate (relighting ONLY slots that do not yet have a captured PNG layer)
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

    const skipTopRelight =
      !top || top.id === "b1-08" || Boolean(topLayerUrl);
    const skipBotRelight =
      !bottom || bottom.id === "b1-10" || Boolean(bottomLayerUrl);
    const skipShoeRelight =
      !shoe || shoe.id === "b2-01" || Boolean(shoeLayerUrl);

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

      if (!skipTopRelight && mt > 8) {
        const a = mt / 255;
        const [cr, cg, cb] = recolorPixel(r, g, b, tr, tg, tb, 26, topContrast);
        nr = Math.round(r * (1 - a) + cr * a);
        ng = Math.round(g * (1 - a) + cg * a);
        nb = Math.round(b * (1 - a) + cb * a);
      } else if (!skipBotRelight && mb > 8) {
        const a = mb / 255;
        const [cr, cg, cb] = recolorPixel(r, g, b, br, bg, bb, 175, 0.92);
        nr = Math.round(r * (1 - a) + cr * a);
        ng = Math.round(g * (1 - a) + cg * a);
        nb = Math.round(b * (1 - a) + cb * a);
      } else if (!skipShoeRelight && ms > 8) {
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
  }, [
    angleIdx,
    top,
    bottom,
    shoe,
    topLayerUrl,
    bottomLayerUrl,
    shoeLayerUrl,
    readyVersion,
  ]);

  async function captureGarmentLayer(garment: Garment) {
    setCapturingId(garment.id);
    setCaptureError(null);
    setAngleIdx(0);
    setAutoRotate(false);
    try {
      const res = await fetch("/api/tryon/layer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ garmentId: garment.id }),
      });
      const data = (await res.json()) as {
        alignedImageDataUrl?: string;
        zone?: string;
        error?: string;
      };
      if (!res.ok || !data.alignedImageDataUrl) {
        setCaptureError(data.error || "No se pudo capturar la capa.");
        return;
      }

      const layerPng = await extractGarmentLayerPng(
        ANGLES[0].base,
        ANGLES[0].mask,
        data.alignedImageDataUrl,
        data.zone || garment.category
      );

      await saveCachedLayer(garment.id, layerPng);
      setCachedLayers((prev) => ({ ...prev, [garment.id]: layerPng }));
    } catch {
      setCaptureError("Error de red al capturar la capa de la prenda.");
    } finally {
      setCapturingId(null);
    }
  }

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
  const slots = [
    { label: "Top", garment: top },
    { label: "Pantalón", garment: bottom },
    { label: "Calzado", garment: shoe },
  ];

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
        {/* z-0: Frozen Canonical Base Figure (Face/Hair/Hands NEVER change) */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-contain object-center"
        />

        {/* z-10: Footwear Real Layer (0° Paper-Doll) */}
        {shoeLayerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shoeLayerUrl}
            alt={shoe?.name ?? "Calzado"}
            draggable={false}
            className="pointer-events-none absolute inset-0 z-10 w-full h-full object-contain object-center"
          />
        )}

        {/* z-20: Bottom Real Layer (0° Paper-Doll) */}
        {bottomLayerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={bottomLayerUrl}
            alt={bottom?.name ?? "Pantalón"}
            draggable={false}
            className="pointer-events-none absolute inset-0 z-20 w-full h-full object-contain object-center"
          />
        )}

        {/* z-30: Top Real Layer (0° Paper-Doll) */}
        {topLayerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={topLayerUrl}
            alt={top?.name ?? "Top"}
            draggable={false}
            className="pointer-events-none absolute inset-0 z-30 w-full h-full object-contain object-center"
          />
        )}

        {/* Top Badges */}
        <div className="pointer-events-none absolute top-3 left-3 z-40 flex items-center gap-1.5">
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
          className="absolute top-3 right-3 z-40 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FDFCFA]/92 hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-[10px] font-technical rounded-sm transition-colors"
        >
          {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {autoRotate ? "Pausar" : "360°"}
        </button>

        {/* Bottom Subtle Telemetry Bar */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-40 flex items-center justify-between px-2.5 py-1 bg-[#FDFCFA]/88 backdrop-blur-sm border border-[#E3DDD3] rounded-sm">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-technical text-[#6B655D]">
            <RotateCw className="w-3 h-3" /> {heightCm} cm · {weightKg} kg
          </span>
          <span className="text-[10px] font-technical text-[#455240]">
            Muñeco O(N)
          </span>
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

      {/* O(N) Single-Garment Layer Capture Strip (Render EACH garment ONCE forever) */}
      <div className="p-3 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm space-y-2">
        <p className="font-technical text-[10px] uppercase tracking-[0.14em] text-[#6B655D]">
          Capas Reales del Muñeco (1 render único por prenda · reutilizable infinito)
        </p>
        <div className="space-y-1.5">
          {slots.map(({ label, garment }) => {
            if (!garment) return null;
            const isNative = NATIVE_BASE_IDS.has(garment.id);
            const hasLayer = isNative || Boolean(cachedLayers[garment.id]);
            const isBusy = capturingId === garment.id;

            return (
              <div
                key={label}
                className="flex items-center justify-between gap-2 text-xs bg-[#FDFCFA] border border-[#E5DFD5] px-2.5 py-1.5 rounded-sm"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[#CFC8BC] shrink-0"
                    style={{ backgroundColor: garment.colorHex }}
                  />
                  <span className="font-technical text-[10px] uppercase text-[#6B655D] shrink-0">
                    {label}:
                  </span>
                  <span className="truncate font-medium text-[#141311]">
                    {garment.name}
                  </span>
                </div>

                {hasLayer ? (
                  <span className="inline-flex items-center gap-1 font-technical text-[10px] text-[#455240] shrink-0">
                    <Check className="w-3 h-3" />
                    {isNative ? "Base" : "Capa lista"}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(capturingId)}
                    onClick={() => captureGarmentLayer(garment)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] font-technical text-[10px] rounded-sm transition-colors disabled:opacity-50 shrink-0"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" /> Capturando…
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3" /> Capturar 1 vez
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {captureError && (
          <p className="text-[11px] text-[#9E4B35] bg-[#9E4B35]/5 border border-[#9E4B35]/20 p-2 rounded-sm">
            {captureError}
          </p>
        )}
      </div>
    </div>
  );
}
