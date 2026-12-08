"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Columns2,
  Play,
  Pause,
  RotateCw,
  Save,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { scoreCustomCombination } from "@/lib/compatibility";
import type {
  BodyProfile,
  Garment,
  OutfitCombination,
  StyleProfile,
} from "@/lib/schema";
import type { TryOnLook } from "@/lib/storage";

interface TryOnPanelProps {
  body: BodyProfile;
  garments: Garment[];
  outfits: OutfitCombination[];
  tryOnLooks: TryOnLook[];
  style: StyleProfile;
  initialCustomIds?: string[] | null;
  onBodySaved: (updated: BodyProfile) => Promise<void>;
}

export function TryOnPanel({
  body,
  garments,
  tryOnLooks,
  style,
  initialCustomIds,
  onBodySaved,
}: TryOnPanelProps) {
  const [mode, setMode] = useState<"studio360" | "mixmatch" | "compare">(
    initialCustomIds?.length ? "mixmatch" : "studio360"
  );
  const [selectedLookId, setSelectedLookId] = useState<string>(
    tryOnLooks[0]?.id ?? ""
  );
  const [compareLookId, setCompareLookId] = useState<string>(
    tryOnLooks[1]?.id ?? tryOnLooks[0]?.id ?? ""
  );

  // 360 Turntable state
  const [angleIdx, setAngleIdx] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const dragStartX = useRef<number | null>(null);

  // Mix & Match custom builder state (Top + Bottom + Footwear)
  const tops = useMemo(
    () => garments.filter((g) => g.category === "top" && g.status !== "archived"),
    [garments]
  );
  const bottoms = useMemo(
    () =>
      garments.filter((g) => g.category === "bottom" && g.status !== "archived"),
    [garments]
  );
  const shoes = useMemo(
    () =>
      garments.filter((g) => g.category === "footwear" && g.status !== "archived"),
    [garments]
  );

  const [pickedTopId, setPickedTopId] = useState<string>(() => {
    const fromInit = initialCustomIds?.find((id) =>
      tops.some((t) => t.id === id)
    );
    return fromInit ?? tops[0]?.id ?? "";
  });
  const [pickedBottomId, setPickedBottomId] = useState<string>(() => {
    const fromInit = initialCustomIds?.find((id) =>
      bottoms.some((b) => b.id === id)
    );
    return fromInit ?? bottoms[0]?.id ?? "";
  });
  const [pickedShoeId, setPickedShoeId] = useState<string>(() => {
    const fromInit = initialCustomIds?.find((id) =>
      shoes.some((s) => s.id === id)
    );
    return fromInit ?? shoes[0]?.id ?? "";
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

  // Mix & Match evaluation + check if exact studio render exists
  const pickedTop = garmentMap.get(pickedTopId) ?? null;
  const pickedBottom = garmentMap.get(pickedBottomId) ?? null;
  const pickedShoe = garmentMap.get(pickedShoeId) ?? null;
  const customSelected = [pickedTop, pickedBottom, pickedShoe].filter(
    (x): x is Garment => Boolean(x)
  );
  const customEval = useMemo(
    () => scoreCustomCombination(customSelected, style),
    [customSelected, style]
  );

  const matchingRender = useMemo(() => {
    return (
      tryOnLooks.find((look) => {
        const hasTop = pickedTopId ? look.garmentIds.includes(pickedTopId) : true;
        const hasBottom = pickedBottomId
          ? look.garmentIds.includes(pickedBottomId)
          : true;
        const hasShoe = pickedShoeId ? look.garmentIds.includes(pickedShoeId) : true;
        return hasTop && hasBottom && hasShoe;
      }) ??
      tryOnLooks.find(
        (look) =>
          pickedTopId &&
          pickedBottomId &&
          look.garmentIds.includes(pickedTopId) &&
          look.garmentIds.includes(pickedBottomId)
      ) ??
      null
    );
  }, [tryOnLooks, pickedTopId, pickedBottomId, pickedShoeId]);

  function randomizeCombo() {
    const activeTops = tops.filter((t) => t.status === "active");
    const activeShoes = shoes.filter((s) => s.status === "active");
    const tPool = activeTops.length ? activeTops : tops;
    const sPool = activeShoes.length ? activeShoes : shoes;
    if (tPool.length) setPickedTopId(tPool[Math.floor(Math.random() * tPool.length)].id);
    if (bottoms.length)
      setPickedBottomId(bottoms[Math.floor(Math.random() * bottoms.length)].id);
    if (sPool.length) setPickedShoeId(sPool[Math.floor(Math.random() * sPool.length)].id);
  }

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

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6B655D]">
            Estudio Try-On · {body.heightCm} cm · {currentWeight} → {targetWeight} kg
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-medium mt-0.5">
            Probador 360° & Armador Libre
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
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
            Estudio 360°
          </button>
          <button
            type="button"
            onClick={() => setMode("mixmatch")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border transition-colors ${
              mode === "mixmatch"
                ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                : "bg-[#FDFCFA] text-[#141311] border-[#DDD7CD] hover:border-[#141311]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Armador Libre (incl. Zapatos)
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

      {/* MODE 1: STUDIO 360° */}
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
                className="w-full h-full object-cover object-top"
              />

              {has360 && (
                <div className="absolute top-3 left-3 px-2.5 py-1 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
                  {currentAngleObj?.label}
                </div>
              )}

              {activeLook && (
                <div className="absolute bottom-3 left-3 right-3 bg-[#FDFCFA]/94 backdrop-blur-sm border border-[#E3DDD3] rounded-sm p-3">
                  <p className="font-technical text-[10px] uppercase tracking-[0.15em] text-[#6B655D]">
                    {activeLook.occasion}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {activeLook.garmentIds.map((gid) => {
                      const g = garmentMap.get(gid);
                      if (!g) return null;
                      return (
                        <span
                          key={gid}
                          className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-[#CFC8BC]"
                            style={{ backgroundColor: g.colorHex }}
                          />
                          {g.name}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 360° Angle Pills */}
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

          {/* Right: Lookbook Switcher + Anthropometrics */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5">
              <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#6B655D] mb-3">
                Looks de Estudio Renderizados ({tryOnLooks.length})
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
                          className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform"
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

            {/* Measurements & Weight Evolution */}
            <div className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 sm:p-6">
              <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6B655D]">
                Ficha Antropométrica & Transición
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
                <div className="p-3 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm">
                  <p className="font-technical text-[10px] uppercase text-[#6B655D]">Estatura</p>
                  <p className="font-editorial text-2xl font-semibold">{body.heightCm} cm</p>
                </div>
                <div className="p-3 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm">
                  <p className="font-technical text-[10px] uppercase text-[#6B655D]">Calzado</p>
                  <p className="font-editorial text-2xl font-semibold">{body.sizes.shoesEu} EU</p>
                  <p className="font-technical text-[10px] text-[#6B655D]">{body.sizes.shoesUs} US</p>
                </div>
                <div className="p-3 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm">
                  <p className="font-technical text-[10px] uppercase text-[#6B655D]">Pantalón</p>
                  <p className="font-editorial text-2xl font-semibold">US {body.sizes.pantsUs}</p>
                  <p className="font-technical text-[10px] text-[#6B655D]">{body.sizes.pantsFr}</p>
                </div>
                <div className="p-3 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm">
                  <p className="font-technical text-[10px] uppercase text-[#6B655D]">Poleras / Int.</p>
                  <p className="font-editorial text-2xl font-semibold">{body.sizes.tops}</p>
                  <p className="font-technical text-[10px] text-[#6B655D]">Int: {body.sizes.underwear}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E3DDD3]">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <p className="font-technical text-[11px] uppercase tracking-[0.14em] text-[#6B655D]">
                    Progreso ({currentWeight} kg → {targetWeight} kg)
                  </p>
                  <span className="font-technical text-xs text-[#455240]">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#EFECE5] rounded-full overflow-hidden mb-4">
                  <div
                    className="h-full bg-[#455240] transition-all duration-300"
                    style={{ width: `${Math.max(4, progressPct)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                      Peso actual (kg)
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
                      Objetivo (kg)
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
        </div>
      )}

      {/* MODE 2: MIX & MATCH CUSTOM OUTFIT STUDIO (INCLUDES ALL SHOES!) */}
      {mode === "mixmatch" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Selectors for Top, Bottom, and Shoes */}
          <div className="lg:col-span-7 bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6B655D]">
                  Armador Interactivo
                </p>
                <h3 className="font-editorial text-2xl font-medium">
                  Arma tu propia combinación (Top + Pantalón + Calzado)
                </h3>
              </div>
              <button
                type="button"
                onClick={randomizeCombo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F6F3EC] hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] text-xs rounded-sm transition-colors shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Sorpréndeme
              </button>
            </div>

            {[
              { label: "1. Top / Polera", items: tops, picked: pickedTopId, setter: setPickedTopId },
              { label: "2. Pantalón", items: bottoms, picked: pickedBottomId, setter: setPickedBottomId },
              { label: "3. Calzado (Tus 7 pares · 46 EU)", items: shoes, picked: pickedShoeId, setter: setPickedShoeId },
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
                        onClick={() => row.setter(item.id)}
                        className={`w-28 shrink-0 text-left rounded-sm border overflow-hidden transition-all ${
                          active
                            ? "border-[#141311] ring-1 ring-[#141311]"
                            : "border-[#E3DDD3] hover:border-[#6B655D]"
                        }`}
                      >
                        <div className="aspect-square w-full bg-[#F6F3EC] overflow-hidden">
                          {item.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div
                              className="w-full h-full"
                              style={{ backgroundColor: item.colorHex }}
                            />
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
          </div>

          {/* Right: Live Evaluation + Visual Board / Matching Studio Render */}
          <div className="lg:col-span-5 bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E3DDD3]">
              <div>
                <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
                  Evaluación en Vivo
                </p>
                <h4 className="font-editorial text-2xl font-medium">
                  Combinación {customEval.verdict}
                </h4>
              </div>
              <div className="text-right">
                <span
                  className={`font-editorial text-3xl font-semibold ${
                    customEval.score >= 80
                      ? "text-[#455240]"
                      : customEval.score >= 65
                      ? "text-[#141311]"
                      : "text-[#9E4B35]"
                  }`}
                >
                  {customEval.score}%
                </span>
              </div>
            </div>

            {/* Visual Preview: Exact studio render if available, else 3-slot lookbook stack */}
            {matchingRender ? (
              <div className="space-y-2">
                <div className="relative aspect-[3/4] w-full overflow-hidden rounded-sm border border-[#E5DFD5] bg-[#F4F1EB]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={matchingRender.imagePath}
                    alt={matchingRender.title}
                    className="w-full h-full object-cover object-top"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] rounded-sm">
                    Render de Estudio Disponible
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {customSelected.map((g) => (
                  <div
                    key={g.id}
                    className="bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm overflow-hidden"
                  >
                    <div className="aspect-[4/5] overflow-hidden">
                      {g.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={g.imageUrl}
                          alt={g.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <p className="p-1.5 text-[10px] font-medium truncate">
                      {g.name}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 text-xs">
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
                  className="w-full h-full object-cover object-top"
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
