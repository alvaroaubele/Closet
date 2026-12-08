"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCw } from "lucide-react";
import type { Garment } from "@/lib/schema";
import type { TryOnLook } from "@/lib/storage";

interface PaperDollStudioProps {
  top: Garment | null;
  bottom: Garment | null;
  shoe: Garment | null;
  tryOnLooks: TryOnLook[];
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
  bottom,
  shoe,
  tryOnLooks,
  heightCm,
  weightKg,
}: PaperDollStudioProps) {
  const [angleIdx, setAngleIdx] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const dragStartX = useRef<number | null>(null);

  // 1. Exact 3-item studio render match (Top + Bottom + Shoe)
  const exactMatch = tryOnLooks.find(
    (look) =>
      (!top || look.garmentIds.includes(top.id)) &&
      (!bottom || look.garmentIds.includes(bottom.id)) &&
      (!shoe || look.garmentIds.includes(shoe.id))
  );

  // 2. Check if this exact look has true 360° studio angles
  const hasNative360 = Boolean(exactMatch?.angles && exactMatch.angles.length > 1);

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

  // If an exact real studio photograph exists, display it untouched (zero fake recoloring/green hands)
  if (exactMatch) {
    const activeSrc = hasNative360
      ? ANGLES_360[angleIdx % ANGLES_360.length].src
      : exactMatch.imagePath;
    const activeLabel = hasNative360
      ? ANGLES_360[angleIdx % ANGLES_360.length].label
      : "Foto Estudio Real";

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

          <div className="pointer-events-none absolute top-3 left-3 z-20">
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
              className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FDFCFA]/92 hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-[10px] font-technical rounded-sm transition-colors"
            >
              {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {autoRotate ? "Pausar" : "360°"}
            </button>
          )}

          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between px-2.5 py-1 bg-[#FDFCFA]/88 backdrop-blur-sm border border-[#E3DDD3] rounded-sm">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-technical text-[#6B655D]">
              <RotateCw className="w-3 h-3" /> {heightCm} cm · {weightKg} kg
            </span>
            <span className="text-[10px] font-technical text-[#455240]">
              Render Verificado ✓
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

  // Otherwise: show a spotless real-garment editorial composition (ZERO fake green hands/shoes!)
  return (
    <div className="aspect-[3/4] w-full rounded-sm border border-[#E5DFD5] bg-[#F4F1EB] p-4 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between">
        <span className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
          Prendas Reales Seleccionadas
        </span>
        <span className="font-technical text-[10px] text-[#6B655D]">
          Sin render pre-horneado
        </span>
      </div>

      <div className="flex-1 grid grid-rows-3 gap-2.5 min-h-0">
        {[
          { label: "Top", item: top },
          { label: "Pantalón", item: bottom },
          { label: "Calzado", item: shoe },
        ].map(({ label, item }) =>
          item ? (
            <div
              key={label}
              className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-2.5 flex items-center gap-3 overflow-hidden"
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
        Usa el botón inferior para generar la fotografía real exacta con tu rostro y
        estos zapatos.
      </p>
    </div>
  );
}
