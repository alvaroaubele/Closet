"use client";

import { useState } from "react";
import { Columns2, Save } from "lucide-react";
import type { BodyProfile, Garment, OutfitCombination } from "@/lib/schema";
import type { TryOnLook } from "@/lib/storage";

interface TryOnPanelProps {
  body: BodyProfile;
  garments: Garment[];
  outfits: OutfitCombination[];
  tryOnLooks: TryOnLook[];
  onBodySaved: () => Promise<void>;
}

export function TryOnPanel({
  body,
  garments,
  tryOnLooks,
  onBodySaved,
}: TryOnPanelProps) {
  const [selectedLookId, setSelectedLookId] = useState<string>(
    tryOnLooks[0]?.id ?? ""
  );
  const [compareMode, setCompareMode] = useState(false);
  const [compareLookId, setCompareLookId] = useState<string>(
    tryOnLooks[1]?.id ?? tryOnLooks[0]?.id ?? ""
  );
  const [currentWeight, setCurrentWeight] = useState(body.currentWeightKg);
  const [targetWeight, setTargetWeight] = useState(body.targetWeightKg);
  const [saving, setSaving] = useState(false);

  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const activeLook =
    tryOnLooks.find((l) => l.id === selectedLookId) ?? tryOnLooks[0] ?? null;
  const secondLook =
    tryOnLooks.find((l) => l.id === compareLookId) ?? tryOnLooks[1] ?? activeLook;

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
      await fetch("/api/body", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...body,
          currentWeightKg: currentWeight,
          targetWeightKg: targetWeight,
        }),
      });
      await onBodySaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
            Fase 3 · Try-On Real con tus Prendas de Tanda 1
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-medium mt-0.5">
            Visualizador Digital & Medidas ({body.heightCm} cm)
          </h2>
        </div>

        {tryOnLooks.length >= 2 && (
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-sm border transition-colors ${
              compareMode
                ? "bg-[#181614] text-[#F7F4EE] border-[#181614]"
                : "bg-[#FCFBF8] text-[#181614] border-[#DDD7CD] hover:border-[#181614]"
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            {compareMode ? "Salir de comparación" : "Comparar 2 looks lado a lado"}
          </button>
        )}
      </div>

      {/* Side-by-Side Comparison View */}
      {compareMode && activeLook && secondLook ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            { label: "Look A", look: activeLook, setter: setSelectedLookId },
            { label: "Look B", look: secondLook, setter: setCompareLookId },
          ].map(({ label, look, setter }) => (
            <div
              key={label}
              className="bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F]">
                  {label}
                </span>
                <select
                  value={look.id}
                  onChange={(e) => setter(e.target.value)}
                  className="text-xs px-2.5 py-1 bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                >
                  {tryOnLooks.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="aspect-[3/4] w-full overflow-hidden rounded-sm border border-[#E6E0D6] bg-[#F4F1EB]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={look.imagePath}
                  alt={look.title}
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div>
                <h3 className="font-editorial text-xl font-medium">{look.title}</h3>
                <p className="text-xs text-[#6D675F] mt-1">{look.notes}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Active Rendered Try-On Portrait */}
          <div className="lg:col-span-5 bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-4 sm:p-5">
            <div className="flex items-baseline justify-between mb-3">
              <div>
                <p className="font-technical text-[10px] uppercase tracking-[0.18em] text-[#6D675F]">
                  {activeLook?.season ?? "Estudio Calibrado"}
                </p>
                <h3 className="font-editorial text-2xl font-medium leading-tight">
                  {activeLook?.title ?? "Tu Modelo Personalizado"}
                </h3>
              </div>
              <span className="font-technical text-[11px] px-2 py-0.5 bg-[#EFECE5] rounded-sm text-[#181614] shrink-0">
                {currentWeight} → {targetWeight} kg
              </span>
            </div>

            <div className="relative aspect-[3/4] w-full overflow-hidden rounded-sm border border-[#E6E0D6] bg-[#F4F1EB]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeLook?.imagePath ?? body.avatar.imagePath}
                alt={activeLook?.title ?? "Avatar calibrado a tus medidas"}
                className="w-full h-full object-cover object-top transition-opacity duration-300"
              />
              {activeLook && (
                <div className="absolute bottom-3 left-3 right-3 bg-[#FCFBF8]/94 backdrop-blur-sm border border-[#E1DBD1] rounded-sm p-3">
                  <p className="font-technical text-[10px] uppercase tracking-[0.15em] text-[#6D675F]">
                    {activeLook.occasion}
                  </p>
                  <p className="text-xs text-[#181614] mt-1 leading-snug">
                    {activeLook.notes}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {activeLook.garmentIds.map((gid) => {
                      const g = garmentMap.get(gid);
                      if (!g) return null;
                      return (
                        <span
                          key={gid}
                          className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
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
          </div>

          {/* Right: Lookbook Switcher + Anthropometrics & Weight Tracker */}
          <div className="lg:col-span-7 space-y-6">
            {/* Real Rendered Look Switcher */}
            <div className="bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5">
              <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#6D675F] mb-3">
                Looks Renderizados con tu Tanda 1 ({tryOnLooks.length})
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {tryOnLooks.map((look) => {
                  const selected = activeLook?.id === look.id;
                  return (
                    <button
                      key={look.id}
                      type="button"
                      onClick={() => setSelectedLookId(look.id)}
                      className={`group text-left rounded-sm border overflow-hidden transition-all ${
                        selected
                          ? "border-[#181614] ring-1 ring-[#181614]"
                          : "border-[#E1DBD1] hover:border-[#6D675F]"
                      }`}
                    >
                      <div className="aspect-[3/4] w-full bg-[#F4F1EB] overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={look.imagePath}
                          alt={look.title}
                          className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform"
                        />
                      </div>
                      <div
                        className={`p-2 ${
                          selected
                            ? "bg-[#181614] text-[#F7F4EE]"
                            : "bg-[#FCFBF8] text-[#181614]"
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
            <div className="bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 sm:p-6">
              <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
                Ficha Antropométrica & Colorimetría
              </p>
              <h3 className="font-editorial text-2xl font-medium mt-0.5 mb-4">
                Parámetros de Calce y Evolución
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                <div className="p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
                  <p className="font-technical text-[10px] uppercase text-[#6D675F]">
                    Estatura
                  </p>
                  <p className="font-editorial text-2xl font-semibold">
                    {body.heightCm} cm
                  </p>
                </div>
                <div className="p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
                  <p className="font-technical text-[10px] uppercase text-[#6D675F]">
                    Calzado
                  </p>
                  <p className="font-editorial text-2xl font-semibold">
                    {body.sizes.shoesEu} EU
                  </p>
                  <p className="font-technical text-[10px] text-[#6D675F]">
                    {body.sizes.shoesUs} US
                  </p>
                </div>
                <div className="p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
                  <p className="font-technical text-[10px] uppercase text-[#6D675F]">
                    Pantalón
                  </p>
                  <p className="font-editorial text-2xl font-semibold">
                    US {body.sizes.pantsUs}
                  </p>
                  <p className="font-technical text-[10px] text-[#6D675F]">
                    {body.sizes.pantsFr}
                  </p>
                </div>
                <div className="p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
                  <p className="font-technical text-[10px] uppercase text-[#6D675F]">
                    Poleras / Int.
                  </p>
                  <p className="font-editorial text-2xl font-semibold">
                    {body.sizes.tops}
                  </p>
                  <p className="font-technical text-[10px] text-[#6D675F]">
                    Int: {body.sizes.underwear}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pb-5 border-b border-[#E1DBD1]">
                <div>
                  <span className="font-technical uppercase text-[#6D675F]">Piel: </span>
                  <span>
                    {body.skinTone.summer} (verano) · {body.skinTone.winter} (invierno)
                  </span>
                </div>
                <div>
                  <span className="font-technical uppercase text-[#6D675F]">Pelo: </span>
                  <span>{body.hairColor}</span>
                </div>
                <div>
                  <span className="font-technical uppercase text-[#6D675F]">Ojos: </span>
                  <span>{body.eyeColor}</span>
                </div>
              </div>

              <div className="pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                  <p className="font-technical text-[11px] uppercase tracking-[0.14em] text-[#6D675F]">
                    Seguimiento de transición ({currentWeight} kg → {targetWeight} kg)
                  </p>
                  <span className="font-technical text-xs text-[#455240]">
                    {progressPct}% del objetivo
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
                    <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                      Peso actual (kg)
                    </label>
                    <input
                      type="number"
                      value={currentWeight}
                      onChange={(e) => setCurrentWeight(Number(e.target.value))}
                      className="w-28 px-3 py-1.5 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                      Peso objetivo (kg)
                    </label>
                    <input
                      type="number"
                      value={targetWeight}
                      onChange={(e) => setTargetWeight(Number(e.target.value))}
                      className="w-28 px-3 py-1.5 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={saveWeight}
                    disabled={saving}
                    className="px-4 py-1.5 bg-[#181614] hover:bg-[#2F2C28] text-[#F7F4EE] text-xs font-medium rounded-sm inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? "Guardando…" : "Actualizar peso"}
                  </button>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[#E1DBD1] space-y-2">
                {body.fitNotes.map((note, idx) => (
                  <p key={idx} className="text-xs text-[#6D675F] leading-relaxed">
                    — {note}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
