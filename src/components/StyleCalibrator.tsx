"use client";

import { useState } from "react";
import { Check, SlidersHorizontal } from "lucide-react";
import type { StyleProfile } from "@/lib/schema";

interface StyleCalibratorProps {
  style: StyleProfile;
  onSaved: (next: StyleProfile) => Promise<void>;
}

const SLIDER_META: {
  key: keyof StyleProfile["sliders"];
  label: string;
  low: string;
  high: string;
}[] = [
  { key: "minimalism", label: "Minimalismo", low: "Expresivo", high: "Depurado" },
  { key: "formality", label: "Formalidad", low: "Relajado", high: "Sastrería" },
  { key: "versatility", label: "Versatilidad Cápsula", low: "Piezas únicas", high: "Máximo cruce" },
  { key: "structure", label: "Estructura / Silueta", low: "Fluido", high: "Estructurado" },
  { key: "colorRestraint", label: "Sobriedad Cromática", low: "Acentos vivos", high: "Neutros puros" },
];

export function StyleCalibrator({ style, onSaved }: StyleCalibratorProps) {
  const [draft, setDraft] = useState<StyleProfile>(style);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  function selectPreset(presetId: string) {
    const preset = draft.presets.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft({
      ...draft,
      activePresetId: preset.id,
      sliders: { ...preset.sliders },
    });
    setSavedNotice(false);
  }

  function updateSlider(key: keyof StyleProfile["sliders"], value: number) {
    setDraft({
      ...draft,
      sliders: { ...draft.sliders, [key]: value },
    });
    setSavedNotice(false);
  }

  async function handleSave() {
    setSaving(true);
    try {
      await fetch("/api/style", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      await onSaved(draft);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Presets */}
      <div className="lg:col-span-5 bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 sm:p-6">
        <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
          Dirección Estética
        </p>
        <h3 className="font-editorial text-2xl font-medium mt-0.5 mb-4">
          Estilos Objetivo Calibrables
        </h3>

        <div className="space-y-2.5">
          {draft.presets.map((preset) => {
            const active = draft.activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset.id)}
                className={`w-full text-left p-4 rounded-sm border transition-colors ${
                  active
                    ? "bg-[#181614] text-[#F7F4EE] border-[#181614]"
                    : "bg-[#F7F4EE] hover:bg-[#EFECE5] text-[#181614] border-[#E6E0D6]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sm">{preset.name}</span>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </div>
                <p
                  className={`text-xs mt-1 leading-relaxed ${
                    active ? "text-[#DDD7CD]" : "text-[#6D675F]"
                  }`}
                >
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Core Palette */}
        <div className="mt-6 pt-5 border-t border-[#E1DBD1]">
          <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-3">
            Paleta Base Recomendada (Invierno Claro / Verano Tostado)
          </p>
          <div className="flex flex-wrap gap-2">
            {draft.corePalette.map((swatch) => (
              <div
                key={swatch.name}
                className="flex items-center gap-2 px-2.5 py-1.5 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm"
              >
                <span
                  className="w-4 h-4 rounded-full border border-[#CFC8BC]"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span className="text-xs">{swatch.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sliders */}
      <div className="lg:col-span-7 bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
                Ajuste Fino en Vivo
              </p>
              <h3 className="font-editorial text-2xl font-medium mt-0.5">
                Calibración del Motor de Curaduría
              </h3>
            </div>
            <SlidersHorizontal className="w-5 h-5 text-[#6D675F]" />
          </div>

          <div className="space-y-5">
            {SLIDER_META.map((item) => (
              <div key={item.key}>
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="text-sm font-medium text-[#181614]">
                    {item.label}
                  </span>
                  <span className="font-technical text-xs text-[#181614]">
                    {draft.sliders[item.key]}/100
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.sliders[item.key]}
                  onChange={(e) => updateSlider(item.key, Number(e.target.value))}
                  className="w-full atelier-slider"
                />
                <div className="flex justify-between font-technical text-[10px] uppercase text-[#6D675F] mt-1">
                  <span>{item.low}</span>
                  <span>{item.high}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-5 border-t border-[#E1DBD1]">
            <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-2">
              Principios Activos
            </p>
            <ul className="space-y-1.5 text-xs text-[#6D675F]">
              {draft.curationPrinciples.map((p, idx) => (
                <li key={idx}>— {p}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#E1DBD1] flex items-center justify-between gap-4">
          <p className="text-xs text-[#6D675F]">
            {savedNotice
              ? "Perfil actualizado: grafo, auditoría y crítica recalibrados."
              : "Al guardar se recalculan todas las combinaciones y recomendaciones."}
          </p>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 bg-[#181614] hover:bg-[#2F2C28] text-[#F7F4EE] text-sm font-medium rounded-sm shrink-0 transition-colors disabled:opacity-50"
          >
            {saving ? "Guardando…" : "Aplicar calibración"}
          </button>
        </div>
      </div>
    </div>
  );
}
