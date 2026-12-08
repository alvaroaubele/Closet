"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Camera,
  Columns2,
  Layers,
  Pause,
  Play,
  RotateCw,
  Save,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";
import { scoreCustomCombination } from "@/lib/compatibility";
import {
  getUpperBodyLayer,
  type BodyProfile,
  type Garment,
  type OutfitCombination,
  type StyleProfile,
} from "@/lib/schema";
import type { DollLayersManifest, TryOnLook } from "@/lib/storage";
import { PaperDollStudio } from "./PaperDollStudio";

interface TryOnPanelProps {
  body: BodyProfile;
  garments: Garment[];
  outfits: OutfitCombination[];
  tryOnLooks: TryOnLook[];
  dollLayers: DollLayersManifest;
  style: StyleProfile;
  initialCustomIds?: string[] | null;
  onBodySaved: (updated: BodyProfile) => Promise<void>;
}

function getCutoutSrc(garment: Garment | null): string | undefined {
  return garment?.imageUrl;
}

function statusSortRank(status: Garment["status"]): number {
  if (status === "active") return 2;
  if (status === "consider_remove") return 1;
  return 0;
}

export function TryOnPanel({
  body,
  garments,
  outfits,
  tryOnLooks,
  dollLayers,
  style,
  initialCustomIds,
  onBodySaved,
}: TryOnPanelProps) {
  const [mode, setMode] = useState<"hybrid" | "studio360" | "compare">("hybrid");
  const [viewerLens, setViewerLens] = useState<"3d" | "cutouts" | "photo">("3d");
  const [selectedLookId, setSelectedLookId] = useState<string>(
    tryOnLooks[0]?.id ?? ""
  );
  const [compareLookId, setCompareLookId] = useState<string>(
    tryOnLooks[1]?.id ?? tryOnLooks[0]?.id ?? ""
  );

  // 360 Photo Turntable state
  const [angleIdx, setAngleIdx] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const dragStartX = useRef<number | null>(null);

  // On-demand Gemini photorealistic render cache (keyed by top:mid:outer:bottom:shoe)
  const [onDemandCache, setOnDemandCache] = useState<Record<string, string>>({});
  const [generatingPhoto, setGeneratingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // 3-Layer Upper-Body + Bottom + Shoe pickers
  // Include ALL wearable garments (active + consider_remove + archived with layers) so nothing is missing!
  const tops = useMemo(
    () =>
      garments
        .filter((g) => getUpperBodyLayer(g) === 1 && g.subcategory !== "underwear")
        .sort((a, b) => {
          const layerDiff =
            Number(Boolean(dollLayers.top[b.id])) -
            Number(Boolean(dollLayers.top[a.id]));
          if (layerDiff !== 0) return layerDiff;
          return statusSortRank(b.status) - statusSortRank(a.status);
        }),
    [garments, dollLayers.top]
  );

  const midLayers = useMemo(
    () =>
      garments
        .filter(
          (g) => getUpperBodyLayer(g) === 2 || Boolean(dollLayers.mid[g.id])
        )
        .sort((a, b) => {
          const layerDiff =
            Number(Boolean(dollLayers.mid[b.id])) -
            Number(Boolean(dollLayers.mid[a.id]));
          if (layerDiff !== 0) return layerDiff;
          return statusSortRank(b.status) - statusSortRank(a.status);
        }),
    [garments, dollLayers.mid]
  );

  const outerLayers = useMemo(
    () =>
      garments
        .filter(
          (g) => getUpperBodyLayer(g) === 3 || Boolean(dollLayers.outer[g.id])
        )
        .sort((a, b) => {
          const layerDiff =
            Number(Boolean(dollLayers.outer[b.id])) -
            Number(Boolean(dollLayers.outer[a.id]));
          if (layerDiff !== 0) return layerDiff;
          return statusSortRank(b.status) - statusSortRank(a.status);
        }),
    [garments, dollLayers.outer]
  );

  const bottoms = useMemo(
    () =>
      garments
        .filter((g) => g.category === "bottom")
        .sort((a, b) => {
          const layerDiff =
            Number(Boolean(dollLayers.bottom[b.id])) -
            Number(Boolean(dollLayers.bottom[a.id]));
          if (layerDiff !== 0) return layerDiff;
          return statusSortRank(b.status) - statusSortRank(a.status);
        }),
    [garments, dollLayers.bottom]
  );

  const shoes = useMemo(
    () =>
      garments
        .filter((g) => g.category === "footwear")
        .sort((a, b) => {
          const layerDiff =
            Number(Boolean(dollLayers.shoe[b.id])) -
            Number(Boolean(dollLayers.shoe[a.id]));
          if (layerDiff !== 0) return layerDiff;
          return statusSortRank(b.status) - statusSortRank(a.status);
        }),
    [garments, dollLayers.shoe]
  );

  const [pickedTopId, setPickedTopId] = useState<string>(() => {
    const fromInit = initialCustomIds?.find((id) =>
      tops.some((t) => t.id === id)
    );
    return fromInit ?? tops.find((t) => t.id === "b1-08")?.id ?? tops[0]?.id ?? "";
  });
  const [pickedMidId, setPickedMidId] = useState<string>(() => {
    const fromInit = initialCustomIds?.find((id) =>
      midLayers.some((m) => m.id === id)
    );
    return fromInit ?? "";
  });
  const [pickedOuterId, setPickedOuterId] = useState<string>(() => {
    const fromInit = initialCustomIds?.find((id) =>
      outerLayers.some((o) => o.id === id)
    );
    return fromInit ?? "";
  });
  const [pickedBottomId, setPickedBottomId] = useState<string>(() => {
    const fromInit = initialCustomIds?.find((id) =>
      bottoms.some((b) => b.id === id)
    );
    return (
      fromInit ?? bottoms.find((b) => b.id === "b1-10")?.id ?? bottoms[0]?.id ?? ""
    );
  });
  const [pickedShoeId, setPickedShoeId] = useState<string>(() => {
    const fromInit = initialCustomIds?.find((id) =>
      shoes.some((s) => s.id === id)
    );
    return fromInit ?? shoes.find((s) => s.id === "b2-01")?.id ?? shoes[0]?.id ?? "";
  });

  // Weight evolution
  const [currentWeight, setCurrentWeight] = useState(body.currentWeightKg);
  const [targetWeight, setTargetWeight] = useState(body.targetWeightKg);
  const [saving, setSaving] = useState(false);

  const garmentMap = useMemo(
    () => new Map(garments.map((g) => [g.id, g])),
    [garments]
  );

  const activeLook =
    tryOnLooks.find((l) => l.id === selectedLookId) ?? tryOnLooks[0] ?? null;
  const secondLook =
    tryOnLooks.find((l) => l.id === compareLookId) ?? tryOnLooks[1] ?? activeLook;

  const activeAngles = activeLook?.angles ?? [];
  const has360 = activeAngles.length >= 2;
  const currentAngleObj = has360
    ? activeAngles[angleIdx % activeAngles.length]
    : null;

  useEffect(() => {
    if (!autoRotate || !has360) return;
    const timer = setInterval(() => {
      setAngleIdx((prev) => (prev + 1) % activeAngles.length);
    }, 1100);
    return () => clearInterval(timer);
  }, [autoRotate, has360, activeAngles.length]);

  function handlePointerDown(e: React.PointerEvent) {
    if (!has360) return;
    dragStartX.current = e.clientX;
    setAutoRotate(false);
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (dragStartX.current === null || !has360) return;
    const delta = e.clientX - dragStartX.current;
    if (Math.abs(delta) >= 48) {
      setAngleIdx((prev) =>
        delta > 0
          ? (prev + 1) % activeAngles.length
          : (prev - 1 + activeAngles.length) % activeAngles.length
      );
      dragStartX.current = e.clientX;
    }
  }

  function handlePointerUp() {
    dragStartX.current = null;
  }

  const pickedTop = garmentMap.get(pickedTopId) ?? null;
  const pickedMid = pickedMidId ? garmentMap.get(pickedMidId) ?? null : null;
  const pickedOuter = pickedOuterId
    ? garmentMap.get(pickedOuterId) ?? null
    : null;
  const pickedBottom = garmentMap.get(pickedBottomId) ?? null;
  const pickedShoe = garmentMap.get(pickedShoeId) ?? null;

  const customSelected = [
    pickedTop,
    pickedMid,
    pickedOuter,
    pickedBottom,
    pickedShoe,
  ].filter((x): x is Garment => Boolean(x));

  const customEval = useMemo(
    () => scoreCustomCombination(customSelected, style),
    [customSelected, style]
  );

  const comboKey = `${pickedTopId}:${pickedMidId}:${pickedOuterId}:${pickedBottomId}:${pickedShoeId}`;
  const exactPreRendered = useMemo(() => {
    if (pickedMidId || pickedOuterId) return null;
    return (
      tryOnLooks.find(
        (look) =>
          (!pickedTopId || look.garmentIds.includes(pickedTopId)) &&
          (!pickedBottomId || look.garmentIds.includes(pickedBottomId)) &&
          (!pickedShoeId || look.garmentIds.includes(pickedShoeId))
      ) ?? null
    );
  }, [tryOnLooks, pickedTopId, pickedMidId, pickedOuterId, pickedBottomId, pickedShoeId]);

  const activePhotoUrl =
    onDemandCache[comboKey] ?? exactPreRendered?.imagePath ?? null;

  async function handleGenerateOnDemandPhoto() {
    setGeneratingPhoto(true);
    setPhotoError(null);
    setViewerLens("photo");
    try {
      const res = await fetch("/api/tryon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topId: pickedTopId,
          midId: pickedMidId || undefined,
          outerId: pickedOuterId || undefined,
          bottomId: pickedBottomId,
          shoeId: pickedShoeId,
        }),
      });
      const data = (await res.json()) as {
        imageDataUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.imageDataUrl) {
        setPhotoError(
          data.error || "No se pudo generar la foto en este momento."
        );
        return;
      }
      setOnDemandCache((prev) => ({
        ...prev,
        [comboKey]: data.imageDataUrl!,
      }));
    } catch {
      setPhotoError("Error de conexión al generar el render de estudio.");
    } finally {
      setGeneratingPhoto(false);
    }
  }

  function randomizeCombo() {
    const activeTops = tops.filter((t) => t.status === "active");
    const activeShoes = shoes.filter((s) => s.status === "active");
    const tPool = activeTops.length ? activeTops : tops;
    const sPool = activeShoes.length ? activeShoes : shoes;
    if (tPool.length) setPickedTopId(tPool[Math.floor(Math.random() * tPool.length)].id);
    // 45% chance to toggle Capa 2 if available
    if (midLayers.length && Math.random() < 0.45) {
      setPickedMidId(midLayers[Math.floor(Math.random() * midLayers.length)].id);
    } else {
      setPickedMidId("");
    }
    if (outerLayers.length && Math.random() < 0.35) {
      setPickedOuterId(
        outerLayers[Math.floor(Math.random() * outerLayers.length)].id
      );
    } else {
      setPickedOuterId("");
    }
    if (bottoms.length)
      setPickedBottomId(bottoms[Math.floor(Math.random() * bottoms.length)].id);
    if (sPool.length) setPickedShoeId(sPool[Math.floor(Math.random() * sPool.length)].id);
    setPhotoError(null);
  }

  const totalCombos =
    Object.keys(dollLayers.top).length *
    (Object.keys(dollLayers.mid).length + 1) *
    (Object.keys(dollLayers.outer).length + 1) *
    Object.keys(dollLayers.bottom).length *
    Object.keys(dollLayers.shoe).length;

  const progressPct = Math.max(
    0,
    Math.min(
      100,
      Math.round(((97 - currentWeight) / Math.max(1, 97 - targetWeight)) * 100)
    )
  );

  async function saveWeight() {
    setSaving(true);
    try {
      const updated: BodyProfile = {
        ...body,
        currentWeightKg: currentWeight,
        targetWeightKg: targetWeight,
      };
      await fetch("/api/body", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
      await onBodySaved(updated);
    } finally {
      setSaving(false);
    }
  }

  const flatLayRows = [
    { label: "Capa 1 · Base", item: pickedTop },
    ...(pickedMid ? [{ label: "Capa 2 · Media Capa", item: pickedMid }] : []),
    ...(pickedOuter ? [{ label: "Capa 3 · Exterior", item: pickedOuter }] : []),
    { label: "Pantalón", item: pickedBottom },
    { label: "Calzado", item: pickedShoe },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Top-Level Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6B655D]">
            Motor Modular 3 Capas · {totalCombos.toLocaleString("es-CL")} Combos en Vivo · {body.heightCm} cm · {currentWeight} →{" "}
            {targetWeight} kg
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-medium mt-0.5">
            Probador por Capas & Estudio Fotográfico
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setMode("hybrid")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border transition-colors ${
              mode === "hybrid"
                ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                : "bg-[#FDFCFA] text-[#141311] border-[#DDD7CD] hover:border-[#141311]"
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            Armador 3 Capas (0 ms)
          </button>
          <button
            type="button"
            onClick={() => setMode("studio360")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border transition-colors ${
              mode === "studio360"
                ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                : "bg-[#FDFCFA] text-[#141311] border-[#DDD7CD] hover:border-[#141311]"
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            Fotos de Estudio
          </button>
          {tryOnLooks.length >= 2 && (
            <button
              type="button"
              onClick={() => setMode("compare")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border transition-colors ${
                mode === "compare"
                  ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                  : "bg-[#FDFCFA] text-[#141311] border-[#DDD7CD] hover:border-[#141311]"
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              Comparar A/B
            </button>
          )}
        </div>
      </div>

      {/* MODE 1: HYBRID O(N) 3-LAYER STUDIO */}
      {mode === "hybrid" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: 3-Lens Visual Stage */}
          <div className="lg:col-span-5 bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-4 sm:p-5 space-y-4 lg:sticky lg:top-20 lg:self-start">
            {/* Lens Switcher */}
            <div className="grid grid-cols-3 gap-1 bg-[#F6F3EC] p-1 rounded-sm border border-[#E5DFD5]">
              <button
                type="button"
                onClick={() => setViewerLens("3d")}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium rounded-sm transition-colors ${
                  viewerLens === "3d"
                    ? "bg-[#141311] text-[#F6F3EC]"
                    : "text-[#6B655D] hover:text-[#141311]"
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                Estudio Capas
              </button>
              <button
                type="button"
                onClick={() => setViewerLens("cutouts")}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium rounded-sm transition-colors ${
                  viewerLens === "cutouts"
                    ? "bg-[#141311] text-[#F6F3EC]"
                    : "text-[#6B655D] hover:text-[#141311]"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Flat-Lay Real
              </button>
              <button
                type="button"
                onClick={() => setViewerLens("photo")}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium rounded-sm transition-colors ${
                  viewerLens === "photo"
                    ? "bg-[#141311] text-[#F6F3EC]"
                    : "text-[#6B655D] hover:text-[#141311]"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                Render IA Exacto
              </button>
            </div>

            {/* Lens A: O(N) 3-Layer Paper-Doll Modular Studio */}
            {viewerLens === "3d" && (
              <PaperDollStudio
                top={pickedTop}
                mid={pickedMid}
                outer={pickedOuter}
                bottom={pickedBottom}
                shoe={pickedShoe}
                tryOnLooks={tryOnLooks}
                dollLayers={dollLayers}
                heightCm={body.heightCm}
                weightKg={currentWeight}
              />
            )}

            {/* Lens B: Editorial Flat-Lay Board */}
            {viewerLens === "cutouts" && (
              <div className="aspect-[3/4] w-full rounded-sm border border-[#E5DFD5] bg-[#F4F1EB] p-4 flex flex-col justify-between gap-2.5">
                <p className="font-technical text-[10px] uppercase tracking-[0.18em] text-[#6B655D] text-center">
                  Tablero Editorial · {flatLayRows.length} Prendas Reales
                </p>
                <div className="flex-1 flex flex-col gap-2 min-h-0 overflow-y-auto">
                  {flatLayRows.map(({ label, item }) =>
                    item ? (
                      <div
                        key={label}
                        className="flex-1 min-h-[68px] bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-2 flex items-center gap-3 overflow-hidden"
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
              </div>
            )}

            {/* Lens C: Photorealistic Studio Render (Cached or On-Demand via Gemini) */}
            {viewerLens === "photo" && (
              <div className="space-y-3">
                {activePhotoUrl ? (
                  <div className="relative aspect-[3/4] w-full rounded-sm overflow-hidden border border-[#E5DFD5] bg-[#F4F1EB]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activePhotoUrl}
                      alt="Render fotográfico de estudio"
                      className="w-full h-full object-contain object-center"
                    />
                    <span className="absolute top-3 left-3 px-2 py-0.5 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] rounded-sm">
                      {onDemandCache[comboKey]
                        ? "Render On-Demand (Cacheado)"
                        : "Render Estudio Base"}
                    </span>
                  </div>
                ) : (
                  <div className="aspect-[3/4] w-full rounded-sm border border-dashed border-[#CFC8BC] bg-[#F4F1EB] p-6 flex flex-col items-center justify-center text-center space-y-4">
                    <Sparkles className="w-7 h-7 text-[#6B655D]" />
                    <div className="space-y-1.5">
                      <h4 className="font-editorial text-2xl font-medium">
                        Render de Estudio 100% Unificado
                      </h4>
                      <p className="text-xs text-[#6B655D] max-w-xs leading-relaxed">
                        El armador por capas te deja probar las {totalCombos.toLocaleString("es-CL")} combinaciones gratis al instante. Usa este botón solo si quieres una foto única re-iluminada de este outfit exacto.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateOnDemandPhoto}
                      disabled={generatingPhoto}
                      className="px-4 py-2.5 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] text-xs font-medium rounded-sm inline-flex items-center gap-2 transition-colors disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {generatingPhoto
                        ? "Renderizando foto con tu rostro…"
                        : "Renderizar Foto Estudio (On-Demand)"}
                    </button>
                    {photoError && (
                      <p className="text-[11px] text-[#9E4B35] bg-[#9E4B35]/5 border border-[#9E4B35]/20 p-2.5 rounded-sm max-w-xs">
                        {photoError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Quick On-Demand Render CTA when browsing in 3D/Cutouts */}
            {viewerLens !== "photo" && (
              <button
                type="button"
                onClick={() => {
                  if (activePhotoUrl) {
                    setViewerLens("photo");
                  } else {
                    handleGenerateOnDemandPhoto();
                  }
                }}
                disabled={generatingPhoto}
                className="w-full py-2.5 px-4 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] text-xs font-medium rounded-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                {activePhotoUrl
                  ? "Ver Foto Estudio Real de esta combinación"
                  : generatingPhoto
                  ? "Renderizando con Gemini…"
                  : "Fotografiar esta combinación en Estudio (On-Demand)"}
              </button>
            )}
          </div>

          {/* Right: 3-Layer Upper + Bottom + Shoe Pickers + Live Evaluation + Weight Tracker */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E3DDD3]">
                <div>
                  <p className="font-technical text-[10px] uppercase tracking-[0.18em] text-[#6B655D]">
                    {totalCombos.toLocaleString("es-CL")} Combinaciones Fotográficas · Costo $0 en Vivo
                  </p>
                  <h3 className="font-editorial text-2xl font-medium">
                    Combinación {customEval.verdict} ·{" "}
                    <span
                      className={
                        customEval.score >= 80
                          ? "text-[#455240]"
                          : customEval.score >= 65
                          ? "text-[#141311]"
                          : "text-[#9E4B35]"
                      }
                    >
                      {customEval.score}%
                    </span>
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={randomizeCombo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F6F3EC] hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-xs rounded-sm transition-colors shrink-0"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Azar
                </button>
              </div>

              {/* Proactive Style-Driven 1-Click Outfit Proposals */}
              {outfits.length > 0 && (
                <div className="bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 font-technical text-[10px] uppercase tracking-[0.16em] text-[#455240]">
                      <Sparkles className="w-3 h-3" />
                      Propuestas para tu estilo:{" "}
                      {style.presets.find((p) => p.id === style.activePresetId)?.name ??
                        "Smart-Casual"}
                    </p>
                    <span className="font-technical text-[9px] text-[#6B655D]">
                      1 toque para vestir
                    </span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {outfits.slice(0, 8).map((o) => {
                      const items = o.garmentIds
                        .map((id) => garmentMap.get(id))
                        .filter((g): g is Garment => Boolean(g));
                      const t = items.find((g) => getUpperBodyLayer(g) === 1);
                      const m = items.find((g) => getUpperBodyLayer(g) === 2);
                      const out = items.find((g) => getUpperBodyLayer(g) === 3);
                      const b = items.find((g) => g.category === "bottom");
                      const s = items.find((g) => g.category === "footwear");
                      const isCurrent =
                        (t?.id ?? "") === pickedTopId &&
                        (m?.id ?? "") === pickedMidId &&
                        (out?.id ?? "") === pickedOuterId &&
                        (b?.id ?? "") === pickedBottomId &&
                        (s?.id ?? "") === pickedShoeId;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            if (t) setPickedTopId(t.id);
                            setPickedMidId(m?.id ?? "");
                            setPickedOuterId(out?.id ?? "");
                            if (b) setPickedBottomId(b.id);
                            if (s) setPickedShoeId(s.id);
                            setPhotoError(null);
                          }}
                          className={`w-44 shrink-0 text-left p-2 rounded-sm border transition-all ${
                            isCurrent
                              ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                              : "bg-[#FDFCFA] text-[#141311] border-[#DDD7CD] hover:border-[#141311]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className="font-technical text-[9px] uppercase opacity-75 truncate">
                              {o.occasion}
                            </span>
                            <span
                              className={`font-technical text-[10px] font-semibold shrink-0 ${
                                isCurrent ? "text-[#C9CEB6]" : "text-[#455240]"
                              }`}
                            >
                              {o.score}%
                            </span>
                          </div>
                          <p className="text-[11px] font-medium truncate">
                            {o.title}
                          </p>
                          <p className="font-technical text-[9px] opacity-70 truncate mt-0.5">
                            {m ? "Capas 1+2 · " : ""}
                            {s?.primaryColor ?? ""}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 1. Capa 1 · Base */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
                    1. Capa 1 · Base ({tops.length} poleras, polos y camisas)
                  </p>
                  <span className="font-technical text-[9px] text-[#455240]">
                    100% renderizadas ✓
                  </span>
                </div>
                <div className="flex gap-2.5 overflow-x-auto pb-2">
                  {tops.map((item) => {
                    const active = pickedTopId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPickedTopId(item.id);
                          setPhotoError(null);
                        }}
                        className={`relative w-28 shrink-0 text-left rounded-sm border overflow-hidden transition-all ${
                          active
                            ? "border-[#141311] ring-1 ring-[#141311]"
                            : "border-[#E3DDD3] hover:border-[#6B655D]"
                        }`}
                      >
                        <div className="relative aspect-square w-full bg-[#F4F1EB] p-1.5 flex items-center justify-center overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getCutoutSrc(item) || item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-contain"
                          />
                          {item.status !== "active" && (
                            <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-[#9E4B35]/90 text-[#F6F3EC] font-technical text-[8px] uppercase rounded-sm">
                              {item.status === "archived" ? "Archiv." : "Revisar"}
                            </span>
                          )}
                        </div>
                        <div
                          className={`p-1.5 ${
                            active
                              ? "bg-[#141311] text-[#F6F3EC]"
                              : "bg-[#FDFCFA] text-[#141311]"
                          }`}
                        >
                          <p className="text-[11px] font-medium truncate">
                            {item.name}
                          </p>
                          <p className="font-technical text-[9px] opacity-70 truncate">
                            {item.primaryColor}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Capa 2 · Media Capa (Polerones / Sweaters) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
                    2. Capa 2 · Media Capa (Polerones y Sweaters · Sobre Capa 1)
                  </p>
                  {pickedMid && (
                    <button
                      type="button"
                      onClick={() => setPickedMidId("")}
                      className="font-technical text-[9px] uppercase text-[#9E4B35] hover:underline"
                    >
                      Quitar capa
                    </button>
                  )}
                </div>
                <div className="flex gap-2.5 overflow-x-auto pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPickedMidId("");
                      setPhotoError(null);
                    }}
                    className={`w-28 shrink-0 text-left rounded-sm border overflow-hidden transition-all flex flex-col justify-between ${
                      pickedMidId === ""
                        ? "border-[#141311] ring-1 ring-[#141311]"
                        : "border-[#E3DDD3] hover:border-[#6B655D]"
                    }`}
                  >
                    <div className="aspect-square w-full bg-[#F4F1EB] flex flex-col items-center justify-center text-[#6B655D] gap-1">
                      <X className="w-5 h-5 opacity-60" />
                      <span className="font-technical text-[9px] uppercase">
                        Solo Capa 1
                      </span>
                    </div>
                    <div
                      className={`p-1.5 ${
                        pickedMidId === ""
                          ? "bg-[#141311] text-[#F6F3EC]"
                          : "bg-[#FDFCFA] text-[#141311]"
                      }`}
                    >
                      <p className="text-[11px] font-medium truncate">Sin Capa 2</p>
                      <p className="font-technical text-[9px] opacity-70 truncate">
                        Opcional
                      </p>
                    </div>
                  </button>

                  {midLayers.map((item) => {
                    const active = pickedMidId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPickedMidId(active ? "" : item.id);
                          setPhotoError(null);
                        }}
                        className={`relative w-28 shrink-0 text-left rounded-sm border overflow-hidden transition-all ${
                          active
                            ? "border-[#141311] ring-1 ring-[#141311]"
                            : "border-[#E3DDD3] hover:border-[#6B655D]"
                        }`}
                      >
                        <div className="relative aspect-square w-full bg-[#F4F1EB] p-1.5 flex items-center justify-center overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getCutoutSrc(item) || item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-contain"
                          />
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[8px] uppercase rounded-sm">
                            Capa 2
                          </span>
                        </div>
                        <div
                          className={`p-1.5 ${
                            active
                              ? "bg-[#141311] text-[#F6F3EC]"
                              : "bg-[#FDFCFA] text-[#141311]"
                          }`}
                        >
                          <p className="text-[11px] font-medium truncate">
                            {item.name}
                          </p>
                          <p className="font-technical text-[9px] opacity-70 truncate">
                            {item.primaryColor}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Capa 3 · Exterior (Chaquetas, Blazers, Abrigos) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
                    3. Capa 3 · Exterior (Chaquetas, Blazers y Abrigos · Sobre Capa 1 y 2)
                  </p>
                  {pickedOuter && (
                    <button
                      type="button"
                      onClick={() => setPickedOuterId("")}
                      className="font-technical text-[9px] uppercase text-[#9E4B35] hover:underline"
                    >
                      Quitar capa
                    </button>
                  )}
                </div>

                {outerLayers.length === 0 ? (
                  <div className="px-3.5 py-2.5 bg-[#F6F3EC] border border-dashed border-[#D8D1C5] rounded-sm flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Layers className="w-4 h-4 text-[#6B655D] shrink-0" />
                      <p className="text-xs text-[#6B655D] leading-snug">
                        <span className="font-medium text-[#141311]">
                          Capa 3 lista para Tanda 4:
                        </span>{" "}
                        cuando subas chaquetas, sobrecamisas, blazers o abrigos se apilarán automáticamente sobre tu Capa 1 y tu Polerón (Capa 2).
                      </p>
                    </div>
                    <span className="font-technical text-[9px] uppercase px-2 py-0.5 bg-[#FDFCFA] border border-[#DDD7CD] text-[#6B655D] rounded-sm shrink-0">
                      0 prendas
                    </span>
                  </div>
                ) : (
                  <div className="flex gap-2.5 overflow-x-auto pb-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPickedOuterId("");
                        setPhotoError(null);
                      }}
                      className={`w-28 shrink-0 text-left rounded-sm border overflow-hidden transition-all flex flex-col justify-between ${
                        pickedOuterId === ""
                          ? "border-[#141311] ring-1 ring-[#141311]"
                          : "border-[#E3DDD3] hover:border-[#6B655D]"
                      }`}
                    >
                      <div className="aspect-square w-full bg-[#F4F1EB] flex flex-col items-center justify-center text-[#6B655D] gap-1">
                        <X className="w-5 h-5 opacity-60" />
                        <span className="font-technical text-[9px] uppercase">
                          Sin Exterior
                        </span>
                      </div>
                      <div
                        className={`p-1.5 ${
                          pickedOuterId === ""
                            ? "bg-[#141311] text-[#F6F3EC]"
                            : "bg-[#FDFCFA] text-[#141311]"
                        }`}
                      >
                        <p className="text-[11px] font-medium truncate">
                          Sin Capa 3
                        </p>
                        <p className="font-technical text-[9px] opacity-70 truncate">
                          Opcional
                        </p>
                      </div>
                    </button>

                    {outerLayers.map((item) => {
                      const active = pickedOuterId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setPickedOuterId(active ? "" : item.id);
                            setPhotoError(null);
                          }}
                          className={`relative w-28 shrink-0 text-left rounded-sm border overflow-hidden transition-all ${
                            active
                              ? "border-[#141311] ring-1 ring-[#141311]"
                              : "border-[#E3DDD3] hover:border-[#6B655D]"
                          }`}
                        >
                          <div className="relative aspect-square w-full bg-[#F4F1EB] p-1.5 flex items-center justify-center overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getCutoutSrc(item) || item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-contain"
                            />
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[8px] uppercase rounded-sm">
                              Capa 3
                            </span>
                          </div>
                          <div
                            className={`p-1.5 ${
                              active
                                ? "bg-[#141311] text-[#F6F3EC]"
                                : "bg-[#FDFCFA] text-[#141311]"
                            }`}
                          >
                            <p className="text-[11px] font-medium truncate">
                              {item.name}
                            </p>
                            <p className="font-technical text-[9px] opacity-70 truncate">
                              {item.primaryColor}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 4. Pantalón & 5. Calzado */}
              {[
                {
                  label: `4. Pantalón (${bottoms.length} modelos)`,
                  items: bottoms,
                  picked: pickedBottomId,
                  setter: setPickedBottomId,
                },
                {
                  label: `5. Calzado (Tus ${shoes.length} pares · 46 EU)`,
                  items: shoes,
                  picked: pickedShoeId,
                  setter: setPickedShoeId,
                },
              ].map((row) => (
                <div key={row.label}>
                  <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D] mb-2">
                    {row.label}
                  </p>
                  <div className="flex gap-2.5 overflow-x-auto pb-2">
                    {row.items.map((item) => {
                      const active = row.picked === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            row.setter(item.id);
                            setPhotoError(null);
                          }}
                          className={`relative w-28 shrink-0 text-left rounded-sm border overflow-hidden transition-all ${
                            active
                              ? "border-[#141311] ring-1 ring-[#141311]"
                              : "border-[#E3DDD3] hover:border-[#6B655D]"
                          }`}
                        >
                          <div className="relative aspect-square w-full bg-[#F4F1EB] p-1.5 flex items-center justify-center overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getCutoutSrc(item) || item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-contain"
                            />
                            {item.status !== "active" && (
                              <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-[#9E4B35]/90 text-[#F6F3EC] font-technical text-[8px] uppercase rounded-sm">
                                {item.status === "archived" ? "Archiv." : "Revisar"}
                              </span>
                            )}
                          </div>
                          <div
                            className={`p-1.5 ${
                              active
                                ? "bg-[#141311] text-[#F6F3EC]"
                                : "bg-[#FDFCFA] text-[#141311]"
                            }`}
                          >
                            <p className="text-[11px] font-medium truncate">
                              {item.name}
                            </p>
                            <p className="font-technical text-[9px] opacity-70 truncate">
                              {item.primaryColor}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Evaluation notes */}
              <div className="pt-3 border-t border-[#EFECE5] space-y-1.5 text-xs">
                {customEval.reasons.map((r, i) => (
                  <p key={i} className="text-[#455240]">
                    ✓ {r}
                  </p>
                ))}
                {customEval.warnings.map((w, i) => (
                  <p
                    key={i}
                    className="text-[#9E4B35] bg-[#9E4B35]/5 border border-[#9E4B35]/20 p-2 rounded-sm"
                  >
                    ! {w}
                  </p>
                ))}
              </div>
            </div>

            {/* Compact Anthropometrics & Weight Saver */}
            <div className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                <p className="font-technical text-[11px] uppercase tracking-[0.14em] text-[#6B655D]">
                  Evolución Real ({currentWeight} kg → {targetWeight} kg) · {body.heightCm} cm · 46 EU
                </p>
                <span className="font-technical text-xs text-[#455240]">
                  {progressPct}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#EFECE5] rounded-full overflow-hidden mb-3">
                <div
                  className="h-full bg-[#455240] transition-all duration-300"
                  style={{ width: `${Math.max(4, progressPct)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                    Peso actual
                  </label>
                  <input
                    type="number"
                    value={currentWeight}
                    onChange={(e) => setCurrentWeight(Number(e.target.value))}
                    className="w-24 px-2.5 py-1.5 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                    Meta
                  </label>
                  <input
                    type="number"
                    value={targetWeight}
                    onChange={(e) => setTargetWeight(Number(e.target.value))}
                    className="w-24 px-2.5 py-1.5 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={saveWeight}
                  disabled={saving}
                  className="px-4 py-1.5 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] text-xs font-medium rounded-sm inline-flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? "Guardando…" : "Guardar peso"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: PRE-RENDERED STUDIO PHOTOS & 360° PHOTO TURNTABLE */}
      {mode === "studio360" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-technical text-[10px] uppercase tracking-[0.18em] text-[#6B655D]">
                  {has360 ? "Arrastra horizontalmente para girar 360°" : activeLook?.season}
                </p>
                <h3 className="font-editorial text-2xl font-medium leading-tight">
                  {activeLook?.title ?? "Modelo Calibrado"}
                </h3>
              </div>
              {has360 && (
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F6F3EC] hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-[11px] font-technical rounded-sm transition-colors shrink-0"
                >
                  {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  {autoRotate ? "Pausar" : "360°"}
                </button>
              )}
            </div>

            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className={`relative aspect-[3/4] w-full overflow-hidden rounded-sm border border-[#E5DFD5] bg-[#F4F1EB] select-none ${
                has360 ? "cursor-grab active:cursor-grabbing" : ""
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  currentAngleObj?.imagePath ??
                  activeLook?.imagePath ??
                  body.avatar.imagePath
                }
                alt={activeLook?.title ?? "Try-On"}
                draggable={false}
                className="w-full h-full object-contain object-center"
              />
              {has360 && (
                <div className="absolute top-3 left-3 px-2.5 py-1 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
                  {currentAngleObj?.label}
                </div>
              )}
            </div>

            {has360 && (
              <div className="grid grid-cols-4 gap-1.5">
                {activeAngles.map((ang, idx) => (
                  <button
                    key={ang.deg}
                    type="button"
                    onClick={() => {
                      setAutoRotate(false);
                      setAngleIdx(idx);
                    }}
                    className={`py-1.5 text-[11px] font-technical rounded-sm border transition-colors ${
                      angleIdx % activeAngles.length === idx
                        ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                        : "bg-[#F6F3EC] text-[#6B655D] border-[#DDD7CD] hover:text-[#141311]"
                    }`}
                  >
                    {ang.deg}°
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5">
            <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#6B655D] mb-3">
              Galería de Renders Fotográficos ({tryOnLooks.length})
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {tryOnLooks.map((look) => {
                const selected = activeLook?.id === look.id;
                return (
                  <button
                    key={look.id}
                    type="button"
                    onClick={() => {
                      setSelectedLookId(look.id);
                      setAngleIdx(0);
                      setAutoRotate(false);
                    }}
                    className={`group text-left rounded-sm border overflow-hidden transition-all ${
                      selected
                        ? "border-[#141311] ring-1 ring-[#141311]"
                        : "border-[#E3DDD3] hover:border-[#6B655D]"
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full bg-[#F4F1EB] overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={look.imagePath}
                        alt={look.title}
                        className="w-full h-full object-contain object-center group-hover:scale-[1.03] transition-transform"
                      />
                      {look.angles && look.angles.length > 1 && (
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[9px] rounded-sm">
                          360°
                        </span>
                      )}
                    </div>
                    <div
                      className={`p-2 ${
                        selected
                          ? "bg-[#141311] text-[#F6F3EC]"
                          : "bg-[#FDFCFA] text-[#141311]"
                      }`}
                    >
                      <p className="text-[11px] font-medium leading-tight line-clamp-2">
                        {look.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: SIDE-BY-SIDE COMPARISON */}
      {mode === "compare" && activeLook && secondLook && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            { label: "Look A", look: activeLook, setter: setSelectedLookId },
            { label: "Look B", look: secondLook, setter: setCompareLookId },
          ].map(({ label, look, setter }) => (
            <div
              key={label}
              className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
                  {label}
                </span>
                <select
                  value={look.id}
                  onChange={(e) => setter(e.target.value)}
                  className="text-xs px-2.5 py-1 bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                >
                  {tryOnLooks.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="aspect-[3/4] w-full overflow-hidden rounded-sm border border-[#E5DFD5] bg-[#F4F1EB]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={look.imagePath}
                  alt={look.title}
                  className="w-full h-full object-contain object-center"
                />
              </div>
              <div>
                <h3 className="font-editorial text-xl font-medium">{look.title}</h3>
                <p className="text-xs text-[#6B655D] mt-1">{look.notes}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
