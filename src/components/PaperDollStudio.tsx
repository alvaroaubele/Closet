"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCw, Layers, Sparkles } from "lucide-react";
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

type StudioEnvId = "alabaster" | "atelier" | "studio" | "evening" | "terrace";

const STUDIO_ENVS: ReadonlyArray<{
  id: StudioEnvId;
  label: string;
  bgImage?: string;
  objectPosition?: string;
  isDark?: boolean;
  vignette?: string;
}> = [
  {
    id: "alabaster",
    label: "Alabastro",
  },
  {
    id: "atelier",
    label: "Atelier Día",
    bgImage: "/images/parallax/s2-scene-3840.webp",
    objectPosition: "64% 50%",
  },
  {
    id: "studio",
    label: "Estudio",
    bgImage: "/images/parallax/s3-scene-3840.webp",
    objectPosition: "62% 52%",
  },
  {
    id: "evening",
    label: "Noche",
    bgImage: "/images/parallax/s4-scene-3840.webp",
    objectPosition: "68% 50%",
    isDark: true,
    vignette:
      "radial-gradient(ellipse at 50% 48%, rgba(20,16,13,0) 45%, rgba(16,13,11,0.42) 100%)",
  },
  {
    id: "terrace",
    label: "Terraza",
    bgImage: "/images/parallax/s5-scene-3840.webp",
    objectPosition: "52% 54%",
  },
];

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
  const [envId, setEnvId] = useState<StudioEnvId>("atelier");
  const [pointerOffset, setPointerOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const dragStartX = useRef<number | null>(null);

  const activeEnv =
    STUDIO_ENVS.find((e) => e.id === envId) ?? STUDIO_ENVS[0];

  // Native 360 turntable is used when on Alabaster studio & exact 360 look with no Capa 2/3
  const exact360Match =
    envId === "alabaster" && !mid && !outer
      ? tryOnLooks.find(
          (look) =>
            Boolean(look.angles && look.angles.length > 1) &&
            (!top || look.garmentIds.includes(top.id)) &&
            (!bottom || look.garmentIds.includes(bottom.id)) &&
            (!shoe || look.garmentIds.includes(shoe.id))
        )
      : undefined;

  const hasNative360 = Boolean(exact360Match);

  // Native-RGBA O(N) 3-Upper-Layer Paper-Doll Stack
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

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (hasNative360 && dragStartX.current !== null) {
      const dx = e.clientX - dragStartX.current;
      if (Math.abs(dx) >= 48) {
        setAngleIdx((prev) =>
          dx > 0
            ? (prev + 1) % ANGLES_360.length
            : (prev - 1 + ANGLES_360.length) % ANGLES_360.length
        );
        dragStartX.current = e.clientX;
      }
      return;
    }

    // Subtle 2.5D fine-pointer parallax on non-touch pointers
    if (e.pointerType === "mouse" && activeEnv.bgImage) {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      setPointerOffset({ x: nx, y: ny });
    }
  }

  function handlePointerLeave() {
    dragStartX.current = null;
    setPointerOffset({ x: 0, y: 0 });
  }

  const totalCombos =
    Object.keys(dollLayers.top).length *
    (Object.keys(dollLayers.mid).length + 1) *
    (Object.keys(dollLayers.outer).length + 1) *
    Object.keys(dollLayers.bottom).length *
    Object.keys(dollLayers.shoe).length;

  const activeLayerBadge = outerLayer
    ? midLayer
      ? "RGBA · Capas 1+2+3"
      : "RGBA · Capas 1+3"
    : midLayer
    ? "RGBA · Capas 1+2"
    : "RGBA Nativo";

  const envSwitcher = (
    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
      {STUDIO_ENVS.map((env) => {
        const active = envId === env.id;
        return (
          <button
            key={env.id}
            type="button"
            onClick={() => setEnvId(env.id)}
            className={`px-2.5 py-1 text-[10px] font-technical uppercase tracking-wider rounded-sm border whitespace-nowrap transition-colors ${
              active
                ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                : "bg-[#F6F3EC] text-[#6B655D] border-[#DDD7CD] hover:border-[#141311] hover:text-[#141311]"
            }`}
          >
            {env.label}
          </button>
        );
      })}
    </div>
  );

  // Case A: Native 360° Turntable on Alabaster Studio
  if (exact360Match) {
    const activeSrc = ANGLES_360[angleIdx % ANGLES_360.length].src;
    const activeLabel = ANGLES_360[angleIdx % ANGLES_360.length].label;

    return (
      <div className="space-y-2.5">
        {envSwitcher}

        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => {
            dragStartX.current = null;
          }}
          onPointerLeave={handlePointerLeave}
          className="relative aspect-[3/4] w-full rounded-sm overflow-hidden border border-[#E5DFD5] bg-[#F4F1EB] select-none cursor-grab active:cursor-grabbing"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={activeSrc}
            alt={exact360Match.title}
            draggable={false}
            className="w-full h-full object-contain object-center"
          />

          <div className="pointer-events-none absolute top-3 left-3 z-50">
            <span className="px-2.5 py-1 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
              {activeLabel}
            </span>
          </div>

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

          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-50 flex items-center justify-between px-2.5 py-1 bg-[#FDFCFA]/88 backdrop-blur-sm border border-[#E3DDD3] rounded-sm">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-technical text-[#6B655D]">
              <RotateCw className="w-3 h-3" /> {heightCm} cm · {weightKg} kg
            </span>
            <span className="text-[10px] font-technical text-[#455240]">
              Giro 360° Real ✓
            </span>
          </div>
        </div>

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
      </div>
    );
  }

  // Case B: SOTA Native-RGBA 3-Layer Stack + 2.5D Parallax Architectural Stage
  if (hasFullDollStack) {
    const bgTx = -pointerOffset.x * 12;
    const bgTy = -pointerOffset.y * 6;
    const subjectTx = pointerOffset.x * 5;
    const subjectTy = pointerOffset.y * 2.5;
    const hasOverLayer = Boolean(midLayer || outerLayer);

    return (
      <div className="space-y-2.5">
        {envSwitcher}

        <div
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="relative aspect-[3/4] w-full rounded-sm overflow-hidden border border-[#E5DFD5] bg-[#EAE4DA] select-none"
        >
          {/* z-0: Dynamic 2.5D Parallax Environment Backdrop */}
          {activeEnv.bgImage ? (
            <div
              className="pointer-events-none absolute inset-0 z-0 transition-transform duration-300 ease-out will-change-transform"
              style={{
                transform: `translate3d(${bgTx}px, ${bgTy}px, 0) scale(1.09)`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeEnv.bgImage}
                alt={activeEnv.label}
                draggable={false}
                className="w-full h-full object-cover"
                style={{
                  objectPosition: activeEnv.objectPosition ?? "50% 50%",
                }}
              />
              {activeEnv.vignette && (
                <div
                  className="absolute inset-0"
                  style={{ background: activeEnv.vignette }}
                />
              )}
            </div>
          ) : (
            <div
              className="pointer-events-none absolute inset-0 z-0"
              style={{
                background:
                  "radial-gradient(ellipse at 50% 35%, #F6F3EC 0%, #EAE4DA 72%, #E2DBD0 100%)",
              }}
            />
          )}

          {/* Subject 2.5D Mid-Plane (Grounded Floor Shadow + 5 Native RGBA Garment Layers) */}
          <div
            className="pointer-events-none absolute inset-0 z-10 transition-transform duration-300 ease-out will-change-transform"
            style={{
              transform: activeEnv.bgImage
                ? `translate3d(${subjectTx}px, ${subjectTy}px, 0)`
                : undefined,
            }}
          >
            {/* Realistic Contact Shadow under Shoes */}
            <div
              className="absolute left-1/2 -translate-x-1/2"
              style={{
                bottom: "3.4%",
                width: "34%",
                height: "4.6%",
                background: activeEnv.isDark
                  ? "radial-gradient(ellipse at center, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.24) 55%, rgba(0,0,0,0) 78%)"
                  : "radial-gradient(ellipse at center, rgba(28,24,20,0.34) 0%, rgba(28,24,20,0.12) 55%, rgba(28,24,20,0) 78%)",
                filter: "blur(3px)",
              }}
            />

            {/* z-10: Native RGBA Bottom (Trousers + Legs + Hands) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={bottomLayer}
              alt={bottom?.name ?? "Pantalón"}
              draggable={false}
              className="absolute inset-0 z-10 w-full h-full object-contain object-center"
              style={{
                filter: activeEnv.isDark
                  ? "brightness(0.92) contrast(1.03)"
                  : undefined,
              }}
            />

            {/* z-20: Native RGBA Footwear */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={shoeLayer}
              alt={shoe?.name ?? "Calzado"}
              draggable={false}
              className="absolute inset-0 z-20 w-full h-full object-contain object-center"
              style={{
                filter: activeEnv.isDark
                  ? "brightness(0.92) contrast(1.03)"
                  : undefined,
              }}
            />

            {/* z-30: Native RGBA Capa 1 Base Top (center-clipped when Capa 2/3 is active so sleeves NEVER poke out) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={topLayer}
              alt={top?.name ?? "Capa 1"}
              draggable={false}
              className="absolute inset-0 z-30 w-full h-full object-contain object-center"
              style={{
                clipPath: hasOverLayer ? "inset(0 39.5% 0 39.5%)" : undefined,
                filter: activeEnv.isDark
                  ? "brightness(0.92) contrast(1.03)"
                  : undefined,
              }}
            />

            {/* z-40: Native RGBA Capa 2 Mid-Layer (Open Hoodie / Sweater) */}
            {midLayer && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={midLayer}
                alt={mid?.name ?? "Capa 2"}
                draggable={false}
                className="absolute inset-0 z-40 w-full h-full object-contain object-center"
                style={{
                  filter: activeEnv.isDark
                    ? "brightness(0.92) contrast(1.03)"
                    : undefined,
                }}
              />
            )}

            {/* z-45: Native RGBA Capa 3 Outer Jacket / Blazer / Coat */}
            {outerLayer && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={outerLayer}
                alt={outer?.name ?? "Capa 3"}
                draggable={false}
                className="absolute inset-0 z-[45] w-full h-full object-contain object-center"
                style={{
                  filter: activeEnv.isDark
                    ? "brightness(0.92) contrast(1.03)"
                    : undefined,
                }}
              />
            )}
          </div>

          <div className="pointer-events-none absolute top-3 left-3 z-50 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
              <Layers className="w-3 h-3" />
              {activeLayerBadge} · 0 ms
            </span>
            {activeEnv.bgImage && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#FDFCFA]/88 text-[#141311] border border-[#DDD7CD] font-technical text-[9px] uppercase tracking-wider rounded-sm">
                <Sparkles className="w-2.5 h-2.5" />
                2.5D
              </span>
            )}
          </div>

          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-50 flex items-center justify-between px-2.5 py-1 bg-[#FDFCFA]/90 backdrop-blur-sm border border-[#E3DDD3] rounded-sm">
            <span className="text-[10px] font-technical text-[#6B655D]">
              {heightCm} cm · {weightKg} kg · {totalCombos.toLocaleString("es-CL")} combos
            </span>
            <span className="text-[10px] font-technical text-[#455240]">
              {activeEnv.label} ✓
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
