"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Layers, RefreshCw, Sparkles } from "lucide-react";
import {
  getUpperBodyLayer,
  type Garment,
  type OutfitCombination,
  type StyleProfile,
} from "@/lib/schema";
import type { DollLayersManifest } from "@/lib/storage";

interface ProactiveStylistFeedProps {
  style: StyleProfile;
  garments: Garment[];
  outfits: OutfitCombination[];
  dollLayers: DollLayersManifest;
  onSelectStylePreset: (presetId: string) => Promise<void>;
  onSelectSeason: (season: StyleProfile["activeSeason"]) => Promise<void>;
  onTryOutfit: (garmentIds: string[]) => void;
}

type OccasionFilter = "all" | "layered" | "office" | "evening" | "casual";

const SEASON_PILLS: Array<{ id: StyleProfile["activeSeason"]; label: string }> = [
  { id: "all", label: "Todo el año" },
  { id: "summer", label: "Verano" },
  { id: "spring", label: "Entretiempo" },
  { id: "autumn", label: "Otoño" },
  { id: "winter", label: "Invierno" },
];

const OCCASION_PILLS: Array<{ id: OccasionFilter; label: string }> = [
  { id: "all", label: "Mejores para ti" },
  { id: "layered", label: "Con Capas (1+2)" },
  { id: "office", label: "Oficina" },
  { id: "evening", label: "Noche / Cena" },
  { id: "casual", label: "Fin de Semana" },
];

function getBackdropForOutfit(occasion: string): {
  src: string;
  pos: string;
  isDark: boolean;
} {
  const lower = occasion.toLowerCase();
  if (lower.includes("noche") || lower.includes("cena")) {
    return {
      src: "/images/parallax/s4-scene-3840.webp",
      pos: "68% 50%",
      isDark: true,
    };
  }
  if (lower.includes("oficina") || lower.includes("tailoring") || lower.includes("capas")) {
    return {
      src: "/images/parallax/s3-scene-3840.webp",
      pos: "62% 52%",
      isDark: false,
    };
  }
  if (lower.includes("verano") || lower.includes("terraza")) {
    return {
      src: "/images/parallax/s5-scene-3840.webp",
      pos: "52% 54%",
      isDark: false,
    };
  }
  return {
    src: "/images/parallax/s2-scene-3840.webp",
    pos: "64% 50%",
    isDark: false,
  };
}

export function ProactiveStylistFeed({
  style,
  garments,
  outfits,
  dollLayers,
  onSelectStylePreset,
  onSelectSeason,
  onTryOutfit,
}: ProactiveStylistFeedProps) {
  const [occasionFilter, setOccasionFilter] = useState<OccasionFilter>("all");
  const [rotationOffset, setRotationOffset] = useState(0);
  const [updatingStyle, setUpdatingStyle] = useState(false);

  const garmentMap = useMemo(
    () => new Map(garments.map((g) => [g.id, g])),
    [garments]
  );

  const activePreset = style.presets.find((p) => p.id === style.activePresetId);

  const filteredOutfits = useMemo(() => {
    const base = outfits.filter((o) => {
      const lower = o.occasion.toLowerCase();
      const hasMid = o.garmentIds.some((id) => {
        const g = garmentMap.get(id);
        return g ? getUpperBodyLayer(g) === 2 || getUpperBodyLayer(g) === 3 : false;
      });
      if (occasionFilter === "layered") return hasMid;
      if (occasionFilter === "office")
        return lower.includes("oficina") || lower.includes("tailoring");
      if (occasionFilter === "evening")
        return lower.includes("noche") || lower.includes("cena");
      if (occasionFilter === "casual")
        return (
          lower.includes("verano") ||
          lower.includes("fin de semana") ||
          lower.includes("diario") ||
          lower.includes("capas")
        );
      return true;
    });
    return base.length > 0 ? base : outfits;
  }, [outfits, occasionFilter, garmentMap]);

  const displayedOutfits = useMemo(() => {
    if (filteredOutfits.length <= 6) return filteredOutfits;
    const start = (rotationOffset * 3) % filteredOutfits.length;
    const rotated = [
      ...filteredOutfits.slice(start),
      ...filteredOutfits.slice(0, start),
    ];
    return rotated.slice(0, 6);
  }, [filteredOutfits, rotationOffset]);

  async function handlePresetClick(presetId: string) {
    if (presetId === style.activePresetId) return;
    setUpdatingStyle(true);
    setRotationOffset(0);
    try {
      await onSelectStylePreset(presetId);
    } finally {
      setUpdatingStyle(false);
    }
  }

  async function handleSeasonClick(season: StyleProfile["activeSeason"]) {
    if (season === style.activeSeason) return;
    setUpdatingStyle(true);
    setRotationOffset(0);
    try {
      await onSelectSeason(season);
    } finally {
      setUpdatingStyle(false);
    }
  }

  return (
    <div className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 sm:p-6 space-y-5">
      {/* Header + Live Style Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#EFECE5]">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 font-technical text-[10px] uppercase tracking-[0.2em] text-[#455240]">
            <Sparkles className="w-3 h-3" />
            Estilista Proactivo · Estilo Activo: {activePreset?.name ?? "Smart-Casual"}
          </p>
          <h3 className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight">
            Combinaciones propuestas para hoy
          </h3>
          <p className="text-xs text-[#6B655D] max-w-2xl leading-relaxed">
            {activePreset?.description} Cambia el estilo o temporada aquí abajo y el atelier
            recalcula al instante nuevas propuestas vestidas sobre tu figura RGBA.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRotationOffset((v) => v + 1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F6F3EC] hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-xs font-medium rounded-sm transition-colors shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${updatingStyle ? "animate-spin" : ""}`} />
          Rotar propuestas
        </button>
      </div>

      {/* Interactive Style Preset Switcher */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D] mr-1">
            Estilo:
          </span>
          {style.presets.map((preset) => {
            const active = preset.id === style.activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={updatingStyle}
                onClick={() => handlePresetClick(preset.id)}
                className={`px-3 py-1.5 text-xs rounded-sm border transition-colors ${
                  active
                    ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                    : "bg-[#F6F3EC] text-[#141311] border-[#DDD7CD] hover:border-[#141311]"
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D] mr-1">
              Ocasión:
            </span>
            {OCCASION_PILLS.map((pill) => {
              const active = occasionFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setOccasionFilter(pill.id);
                    setRotationOffset(0);
                  }}
                  className={`px-2.5 py-1 text-[11px] rounded-sm border transition-colors ${
                    active
                      ? "bg-[#455240] text-[#F6F3EC] border-[#455240]"
                      : "bg-[#FDFCFA] text-[#6B655D] border-[#E3DDD3] hover:text-[#141311]"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {SEASON_PILLS.map((sp) => {
              const active = style.activeSeason === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  disabled={updatingStyle}
                  onClick={() => handleSeasonClick(sp.id)}
                  className={`px-2 py-1 text-[10px] font-technical uppercase rounded-sm border transition-colors ${
                    active
                      ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                      : "bg-[#F6F3EC] text-[#6B655D] border-[#E3DDD3] hover:text-[#141311]"
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Dressed Native-RGBA Visual Outfit Proposals Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayedOutfits.map((outfit) => {
          const items = outfit.garmentIds
            .map((id) => garmentMap.get(id))
            .filter((g): g is Garment => Boolean(g));
          const topItem = items.find((g) => getUpperBodyLayer(g) === 1);
          const midItem = items.find((g) => getUpperBodyLayer(g) === 2);
          const outerItem = items.find((g) => getUpperBodyLayer(g) === 3);
          const bottomItem = items.find((g) => g.category === "bottom");
          const shoeItem = items.find((g) => g.category === "footwear");

          const topUrl = topItem ? dollLayers.top[topItem.id] : undefined;
          const midUrl = midItem ? dollLayers.mid[midItem.id] : undefined;
          const outerUrl = outerItem ? dollLayers.outer[outerItem.id] : undefined;
          const bottomUrl = bottomItem ? dollLayers.bottom[bottomItem.id] : undefined;
          const shoeUrl = shoeItem ? dollLayers.shoe[shoeItem.id] : undefined;
          const backdrop = getBackdropForOutfit(outfit.occasion);
          const hasOverLayer = Boolean(midUrl || outerUrl);

          return (
            <article
              key={outfit.id}
              className="group bg-[#F6F3EC] border border-[#E3DDD3] hover:border-[#141311] rounded-sm overflow-hidden flex flex-col transition-all"
            >
              {/* Live 0ms Dressed Native-RGBA Preview */}
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#EAE4DA]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={backdrop.src}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 z-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  style={{ objectPosition: backdrop.pos }}
                />
                <div
                  className="absolute left-1/2 -translate-x-1/2 z-[5]"
                  style={{
                    bottom: "3.4%",
                    width: "34%",
                    height: "4.4%",
                    background: backdrop.isDark
                      ? "radial-gradient(ellipse at center, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0) 76%)"
                      : "radial-gradient(ellipse at center, rgba(28,24,20,0.32) 0%, rgba(28,24,20,0) 76%)",
                    filter: "blur(3px)",
                  }}
                />
                {bottomUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={bottomUrl}
                    alt={bottomItem?.name ?? "Pantalón"}
                    className="absolute inset-0 z-10 w-full h-full object-contain object-center"
                    style={{
                      filter: backdrop.isDark ? "brightness(0.92)" : undefined,
                    }}
                  />
                )}
                {shoeUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={shoeUrl}
                    alt={shoeItem?.name ?? "Calzado"}
                    className="absolute inset-0 z-20 w-full h-full object-contain object-center"
                    style={{
                      filter: backdrop.isDark ? "brightness(0.92)" : undefined,
                    }}
                  />
                )}
                {topUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={topUrl}
                    alt={topItem?.name ?? "Capa 1"}
                    className="absolute inset-0 z-30 w-full h-full object-contain object-center"
                    style={{
                      clipPath: hasOverLayer ? "inset(0 39.5% 0 39.5%)" : undefined,
                      filter: backdrop.isDark ? "brightness(0.92)" : undefined,
                    }}
                  />
                )}
                {midUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={midUrl}
                    alt={midItem?.name ?? "Capa 2"}
                    className="absolute inset-0 z-40 w-full h-full object-contain object-center"
                    style={{
                      filter: backdrop.isDark ? "brightness(0.92)" : undefined,
                    }}
                  />
                )}
                {outerUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={outerUrl}
                    alt={outerItem?.name ?? "Capa 3"}
                    className="absolute inset-0 z-[45] w-full h-full object-contain object-center"
                    style={{
                      filter: backdrop.isDark ? "brightness(0.92)" : undefined,
                    }}
                  />
                )}

                <div className="absolute top-2.5 left-2.5 right-2.5 z-50 flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[9px] uppercase tracking-wider rounded-sm truncate">
                    {outfit.occasion}
                  </span>
                  <span className="px-2 py-0.5 bg-[#FDFCFA]/92 text-[#455240] border border-[#DDD7CD] font-technical text-[10px] font-semibold rounded-sm shrink-0">
                    {outfit.score}%
                  </span>
                </div>

                {hasOverLayer && (
                  <span className="absolute bottom-2.5 left-2.5 z-50 inline-flex items-center gap-1 px-2 py-0.5 bg-[#455240]/92 text-[#F6F3EC] font-technical text-[9px] uppercase rounded-sm">
                    <Layers className="w-2.5 h-2.5" />
                    Capas 1+2
                  </span>
                )}
              </div>

              {/* Outfit Details & 1-Tap Try-On Action */}
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3 bg-[#FDFCFA]">
                <div className="space-y-1.5">
                  <h4 className="font-editorial text-lg font-medium leading-tight">
                    {outfit.title}
                  </h4>
                  <p className="text-[11px] text-[#6B655D] leading-relaxed">
                    {outfit.rationale}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {items.map((g) => (
                      <span
                        key={g.id}
                        className="px-1.5 py-0.5 bg-[#F6F3EC] border border-[#E5DFD5] text-[10px] text-[#3A352F] rounded-sm truncate max-w-[140px]"
                      >
                        {g.name}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onTryOutfit(outfit.garmentIds)}
                  className="w-full py-2 px-3 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] text-xs font-medium rounded-sm inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  Probar y ajustar en estudio
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
