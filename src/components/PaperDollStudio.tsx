"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCw, Layers } from "lucide-react";
import type { Garment } from "@/lib/schema";
import type { DollLayersManifest, TryOnLook } from "@/lib/storage";

interface PaperDollStudioProps {
  top: Garment | null;
  mid?: Garment | null;
  outer?: Garment | null;
  bottom: Garment | null;
  shoe: Garment | null;
  tryOnLooks: TryOnLook[];
  dollLayers: DollLayersManifest;
  heightCm: number;
  weightKg: number;
}

const ANGLES_360 = [
  { deg: 0, label: "Frente 0°", src: "/images/tryon/chukka-0.jpg" },
  { deg: 90, label: "Perfil Der. 90°", src: "/images/tryon/chukka-90.jpg" },
  { deg: 180, label: "Espalda 180°", src: "/images/tryon/chukka-180.jpg" },
  { deg: 270, label: "Perfil Izq. 270°", src: "/images/tryon/chukka-270.jpg" },
] as const;

export function PaperDollStudio({
  top,
  mid = null,
  outer = null,
  bottom,
  shoe,
  tryOnLooks,
  dollLayers,
  heightCm,
  weightKg,
}: PaperDollStudioProps) {
  const [angleIdx, setAngleIdx] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const dragStartX = useRef<number | null>(null);

  // 1. Check if this exact combo has a native full-scene or 360° render.
  // When Capa 2 (mid) or Capa 3 (outer) is selected, always use the live modular Z-order stack
  // so ANY Capa 1 base top shows cleanly through the open mid/outer layer!
  const exactMatch =
    !mid && !outer
      ? tryOnLooks.find(
          (look) =>
            (!top || look.garmentIds.includes(top.id)) &&
            (!bottom || look.garmentIds.includes(bottom.id)) &&
            (!shoe || look.garmentIds.includes(shoe.id))
        )
      : undefined;

  const hasNative360 = Boolean(exactMatch?.angles && exactMatch.angles.length > 1);

  // 2. O(N) 3-Upper-Layer Modular Paper-Doll Stack (0 ms at 768x1024 studio quality)
  const topLayer = top ? dollLayers.top[top.id] : undefined;
  const midLayer = mid ? dollLayers.mid[mid.id] : undefined;
  const outerLayer = outer ? dollLayers.outer[outer.id] : undefined;
  const bottomLayer = bottom ? dollLayers.bottom[bottom.id] : undefined;
  const shoeLayer = shoe ? dollLayers.shoe[shoe.id] : undefined;

  const midReady = !mid || Boolean(midLayer);
  const outerReady = !outer || Boolean(outerLayer);
  const hasFullDollStack = Boolean(
    topLayer && bottomLayer && shoeLayer && midReady && outerReady
  );

  useEffect(() => {
    if (!autoRotate || !hasNative360) return;
    const timer = setInterval(() => {
      setAngleIdx((prev) => (prev + 1) % ANGLES_360.length);
    }, 1050);
    return () => clearInterval(timer);
  }, [autoRotate, hasNative360]);

  function handlePointerDown(e: React.PointerEvent) {
    if (!hasNative360) return;
    dragStartX.current = e.clientX;
    setAutoRotate(false);
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (dragStartX.current === null || !hasNative360) return;
    const dx = e.clientX - dragStartX.current;
    if (Math.abs(dx) >= 48) {
      setAngleIdx((prev) =>
        dx > 0
          ? (prev + 1) % ANGLES_360.length
          : (prev - 1 + ANGLES_360.length) % ANGLES_360.length
      );
      dragStartX.current = e.clientX;
    }
  }

  function handlePointerUp() {
    dragStartX.current = null;
  }

  const totalCombos =
    Object.keys(dollLayers.top).length *
    (Object.keys(dollLayers.mid).length + 1) *
    (Object.keys(dollLayers.outer).length + 1) *
    Object.keys(dollLayers.bottom).length *
    Object.keys(dollLayers.shoe).length;

  const activeLayerBadge = outerLayer
    ? midLayer
      ? "Capas 1 + 2 + 3"
      : "Capas 1 + 3"
    : midLayer
    ? "Capas 1 + 2"
    : "Muñeco O(N)";

  // Case A: Exact pre-rendered photo (or 360° turntable when no Capa 2/3 is layered)
  if (exactMatch) {
    const activeSrc = hasNative360
      ? ANGLES_360[angleIdx % ANGLES_360.length].src
      : exactMatch.imagePath;
    const activeLabel = hasNative360
      ? ANGLES_360[angleIdx % ANGLES_360.length].label
      : "Foto Estudio Directa";

    return (
      <div className="space-y-3">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`relative aspect-[3/4] w-full rounded-sm overflow-hidden border border-[#E5DFD5] bg-[#F4F1EB] select-none ${
            hasNative360 ? "cursor-grab active:cursor-grabbing" : ""
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={activeSrc}
            alt={exactMatch.title}
            draggable={false}
            className="w-full h-full object-contain object-center"
          />

          <div className="pointer-events-none absolute top-3 left-3 z-50">
            <span className="px-2.5 py-1 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
              {activeLabel}
            </span>
          </div>

          {hasNative360 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAutoRotate((v) => !v);
              }}
              className="absolute top-3 right-3 z-50 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FDFCFA]/92 hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-[10px] font-technical rounded-sm transition-colors"
            >
              {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {autoRotate ? "Pausar" : "360°"}
            </button>
          )}

          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-50 flex items-center justify-between px-2.5 py-1 bg-[#FDFCFA]/88 backdrop-blur-sm border border-[#E3DDD3] rounded-sm">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-technical text-[#6B655D]">
              <RotateCw className="w-3 h-3" /> {heightCm} cm · {weightKg} kg
            </span>
            <span className="text-[10px] font-technical text-[#455240]">
              Estudio Real ✓
            </span>
          </div>
        </div>

        {hasNative360 && (
          <div className="grid grid-cols-4 gap-1.5">
            {ANGLES_360.map((ang, idx) => (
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
        )}
      </div>
    );
  }

  // Case B: O(N) 3-Layer Modular Paper-Doll Stack
  // Z-Order: Bottom (z-0) -> Shoe (z-10) -> Capa 1 Base (z-20) -> Capa 2 Mid (z-30) -> Capa 3 Outer (z-40)
  if (hasFullDollStack) {
    return (
      <div className="space-y-3">
        <div className="relative aspect-[3/4] w-full rounded-sm overflow-hidden border border-[#E5DFD5] bg-[#F4F1EB] select-none">
          {/* z-0: Aligned Bottom Plate (High Waistband, Legs, Hands, Backdrop) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={bottomLayer}
            alt={bottom?.name ?? "Pantalón"}
            draggable={false}
            className="absolute inset-0 z-0 w-full h-full object-contain object-center"
          />

          {/* z-10: Feathered Ankle-to-Floor Real Footwear Layer */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={shoeLayer}
            alt={shoe?.name ?? "Calzado"}
            draggable={false}
            className="pointer-events-none absolute inset-0 z-10 w-full h-full object-contain object-center"
          />

          {/* z-20: Capa 1 Base Top (Frozen Face + Exact Hem) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={topLayer}
            alt={top?.name ?? "Capa 1"}
            draggable={false}
            className="pointer-events-none absolute inset-0 z-20 w-full h-full object-contain object-center"
          />

          {/* z-30: Capa 2 Mid-Layer (Open Hoodie / Sweater with transparent chest window over Capa 1) */}
          {midLayer && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={midLayer}
              alt={mid?.name ?? "Capa 2"}
              draggable={false}
              className="pointer-events-none absolute inset-0 z-30 w-full h-full object-contain object-center"
            />
          )}

          {/* z-40: Capa 3 Outer Jacket / Blazer / Coat (Open over Capa 1 + Capa 2) */}
          {outerLayer && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={outerLayer}
              alt={outer?.name ?? "Capa 3"}
              draggable={false}
              className="pointer-events-none absolute inset-0 z-40 w-full h-full object-contain object-center"
            />
          )}

          <div className="pointer-events-none absolute top-3 left-3 z-50">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
              <Layers className="w-3 h-3" />
              {activeLayerBadge} · 0 ms
            </span>
          </div>

          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-50 flex items-center justify-between px-2.5 py-1 bg-[#FDFCFA]/88 backdrop-blur-sm border border-[#E3DDD3] rounded-sm">
            <span className="text-[10px] font-technical text-[#6B655D]">
              {heightCm} cm · {weightKg} kg · {totalCombos.toLocaleString("es-CL")} combos
            </span>
            <span className="text-[10px] font-technical text-[#455240]">
              Capas Reales ✓
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Fallback for newly uploaded garments without a studio plate yet
  const fallbackRows = [
    { label: "Capa 1 · Base", item: top },
    ...(mid ? [{ label: "Capa 2 · Media Capa", item: mid }] : []),
    ...(outer ? [{ label: "Capa 3 · Exterior", item: outer }] : []),
    { label: "Pantalón", item: bottom },
    { label: "Calzado", item: shoe },
  ];

  return (
    <div className="aspect-[3/4] w-full rounded-sm border border-[#E5DFD5] bg-[#F4F1EB] p-4 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between">
        <span className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
          Prendas Reales Seleccionadas
        </span>
        <span className="font-technical text-[10px] text-[#6B655D]">
          Sin placa modular aún
        </span>
      </div>

      <div className="flex-1 flex flex-col gap-2 min-h-0 overflow-y-auto">
        {fallbackRows.map(({ label, item }) =>
          item ? (
            <div
              key={label}
              className="flex-1 min-h-[68px] bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-2.5 flex items-center gap-3 overflow-hidden"
            >
              {item.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="h-full aspect-square object-cover rounded-sm border border-[#EFECE5] shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="font-technical text-[9px] uppercase text-[#6B655D]">
                  {label} · {item.size}
                </p>
                <p className="font-editorial text-base font-medium leading-tight truncate">
                  {item.name}
                </p>
                <p className="font-technical text-[10px] text-[#6B655D] truncate">
                  {item.primaryColor}
                </p>
              </div>
            </div>
          ) : null
        )}
      </div>

      <p className="text-[11px] text-[#6B655D] text-center">
        Prenda nueva sin placa modular — usa el botón inferior si deseas
        fotografiarla en estudio.
      </p>
    </div>
  );
}
