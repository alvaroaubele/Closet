"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import type { BodyProfile, Garment, OutfitCombination } from "@/lib/schema";

interface TryOnPanelProps {
  body: BodyProfile;
  garments: Garment[];
  outfits: OutfitCombination[];
  onBodySaved: () => Promise<void>;
}

export function TryOnPanel({
  body,
  garments,
  outfits,
  onBodySaved,
}: TryOnPanelProps) {
  const [selectedOutfitId, setSelectedOutfitId] = useState<string>(
    outfits[0]?.id ?? ""
  );
  const [currentWeight, setCurrentWeight] = useState(body.currentWeightKg);
  const [targetWeight, setTargetWeight] = useState(body.targetWeightKg);
  const [saving, setSaving] = useState(false);

  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const activeOutfit =
    outfits.find((o) => o.id === selectedOutfitId) ?? outfits[0] ?? null;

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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Calibrated AI Avatar Lookbook */}
      <div className="lg:col-span-5 bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-4 sm:p-5">
        <div className="flex items-baseline justify-between mb-3">
          <div>
            <p className="font-technical text-[10px] uppercase tracking-[0.18em] text-[#6D675F]">
              Fase 1 · Mockup Calibrado
            </p>
            <h3 className="font-editorial text-2xl font-medium">
              Tu Avatar de Prueba ({body.heightCm} cm)
            </h3>
          </div>
          <span className="font-technical text-[11px] px-2 py-0.5 bg-[#EFECE5] rounded-sm text-[#181614]">
            {currentWeight} → {targetWeight} kg
          </span>
        </div>

        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-sm border border-[#E6E0D6] bg-[#F4F1EB]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={body.avatar.imagePath}
            alt="Avatar calibrado a tus medidas"
            className="w-full h-full object-cover object-top"
          />
          {activeOutfit && (
            <div className="absolute bottom-3 left-3 right-3 bg-[#FCFBF8]/92 backdrop-blur-sm border border-[#E1DBD1] rounded-sm p-3">
              <p className="font-technical text-[10px] uppercase tracking-[0.15em] text-[#6D675F]">
                Look seleccionado · {activeOutfit.score}% cohesión
              </p>
              <p className="font-editorial text-lg font-medium leading-tight mt-0.5">
                {activeOutfit.title}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {activeOutfit.garmentIds.map((gid) => {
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
                      {g.primaryColor}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Measurements, Transition Tracker & Outfit Switcher */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 sm:p-6">
          <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
            Ficha Antropométrica & Colorimetría
          </p>
          <h3 className="font-editorial text-2xl font-medium mt-0.5 mb-4">
            Parámetros de Calce y Evolución
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
            <div className="p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
              <p className="font-technical text-[10px] uppercase text-[#6D675F]">Estatura</p>
              <p className="font-editorial text-2xl font-semibold">{body.heightCm} cm</p>
            </div>
            <div className="p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
              <p className="font-technical text-[10px] uppercase text-[#6D675F]">Calzado</p>
              <p className="font-editorial text-2xl font-semibold">
                {body.sizes.shoesEu} EU
              </p>
              <p className="font-technical text-[10px] text-[#6D675F]">
                {body.sizes.shoesUs} US
              </p>
            </div>
            <div className="p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
              <p className="font-technical text-[10px] uppercase text-[#6D675F]">Pantalón</p>
              <p className="font-editorial text-2xl font-semibold">
                US {body.sizes.pantsUs}
              </p>
              <p className="font-technical text-[10px] text-[#6D675F]">
                {body.sizes.pantsFr}
              </p>
            </div>
            <div className="p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
              <p className="font-technical text-[10px] uppercase text-[#6D675F]">Poleras / Int.</p>
              <p className="font-editorial text-2xl font-semibold">{body.sizes.tops}</p>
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

          {/* Weight Transition Control */}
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

        {/* Look Selector */}
        <div className="bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5">
          <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#6D675F] mb-3">
            Previsualizar combinaciones en tu perfil
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {outfits.slice(0, 6).map((outfit) => {
              const selected = activeOutfit?.id === outfit.id;
              return (
                <button
                  key={outfit.id}
                  type="button"
                  onClick={() => setSelectedOutfitId(outfit.id)}
                  className={`p-3 text-left rounded-sm border transition-colors ${
                    selected
                      ? "bg-[#181614] text-[#F7F4EE] border-[#181614]"
                      : "bg-[#F7F4EE] hover:bg-[#EFECE5] text-[#181614] border-[#E6E0D6]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">
                      {outfit.title}
                    </span>
                    <span className="font-technical text-xs opacity-80">
                      {outfit.score}%
                    </span>
                  </div>
                  <p className="text-xs opacity-75 mt-1 truncate">
                    {outfit.occasion}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
