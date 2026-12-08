"use client";

import { useState } from "react";
import { Check, AlertTriangle, X, Sparkles, Upload } from "lucide-react";
import type {
  BodyProfile,
  CritiqueResult,
  Garment,
  ShoppingCandidateInput,
  StyleProfile,
} from "@/lib/schema";
import { evaluateCandidateLocally } from "@/lib/compatibility";

interface ShoppingCriticPanelProps {
  garments: Garment[];
  style: StyleProfile;
  body: BodyProfile;
  onSavedWishlist: () => Promise<void>;
}

const QUICK_EXAMPLES: { label: string; data: ShoppingCandidateInput }[] = [
  {
    label: "Botín Chelsea Gamuza Espresso (46 EU)",
    data: {
      name: "Botín Chelsea Gamuza Espresso",
      category: "footwear",
      subcategory: "boots",
      primaryColor: "Espresso",
      colorHex: "#3B2B23",
      colorFamily: "earth",
      pattern: "textured",
      fabric: "Gamuza hidrofugada",
      fit: "regular",
      formality: 4,
      seasons: ["autumn", "winter", "spring"],
      notes: "Visto en tienda — suela fina de goma.",
    },
  },
  {
    label: "Chino Beige Sastre (US 36)",
    data: {
      name: "Chino Beige Arena Sastre",
      category: "bottom",
      subcategory: "chinos",
      primaryColor: "Piedra / Beige",
      colorHex: "#C9BDA6",
      colorFamily: "neutral",
      pattern: "solid",
      fabric: "Algodón sarga",
      fit: "slim",
      formality: 3,
      seasons: ["spring", "summer", "autumn"],
      notes: "Talla 36 actual, precio medio-alto.",
    },
  },
  {
    label: "Chaqueta Bomber Estampada Roja",
    data: {
      name: "Chaqueta Bomber Logo Rojo",
      category: "outerwear",
      subcategory: "bomber",
      primaryColor: "Rojo Vivo",
      colorHex: "#B83227",
      colorFamily: "bright",
      pattern: "graphic",
      fabric: "Nylon brillante",
      fit: "oversized",
      formality: 1,
      seasons: ["autumn", "winter"],
      notes: "Oferta online con logo grande en espalda.",
    },
  },
];

export function ShoppingCriticPanel({
  garments,
  style,
  body,
  onSavedWishlist,
}: ShoppingCriticPanelProps) {
  const [form, setForm] = useState<ShoppingCandidateInput>(QUICK_EXAMPLES[0].data);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | undefined>(undefined);
  const [imageMimeType, setImageMimeType] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [savingWishlist, setSavingWishlist] = useState(false);
  const [wishlistSaved, setWishlistSaved] = useState(false);
  const [result, setResult] = useState<CritiqueResult | null>(null);

  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setWishlistSaved(false);
    try {
      const res = await fetch("/api/critic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          imageBase64,
          imageMimeType,
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as CritiqueResult;
      setResult(data);
    } catch {
      setResult(evaluateCandidateLocally(form, garments, style, body));
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveToWishlist() {
    setSavingWishlist(true);
    try {
      await fetch("/api/wardrobe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          subcategory: form.subcategory || form.category,
          primaryColor: form.primaryColor,
          colorHex: form.colorHex,
          colorFamily: form.colorFamily,
          pattern: form.pattern,
          fabric: form.fabric || "Por confirmar",
          fit: form.fit,
          size:
            form.category === "footwear"
              ? `${body.sizes.shoesEu} EU`
              : form.category === "bottom"
              ? `US ${body.sizes.pantsUs}`
              : body.sizes.tops,
          formality: form.formality,
          seasons: form.seasons,
          condition: "excellent",
          status: "wishlist",
          weightSensitive: form.category === "bottom",
          batch: "wishlist",
          styleTags: [style.activePresetId],
          notes: `Candidata evaluada (${result?.synergyScore ?? 0}% sinergia · ${result?.verdict ?? "evaluar"}). ${form.notes ?? ""}`,
        }),
      });
      setWishlistSaved(true);
      await onSavedWishlist();
    } finally {
      setSavingWishlist(false);
    }
  }

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setImageMimeType(file.type || "image/jpeg");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(",")[1];
      setImageBase64(base64);
    };
    reader.readAsDataURL(file);
    if (!form.name) {
      setForm((prev) => ({
        ...prev,
        name: file.name.replace(/\.[^.]+$/, ""),
      }));
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Candidate Input */}
      <form
        onSubmit={handleEvaluate}
        className="lg:col-span-5 bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 sm:p-6 space-y-5"
      >
        <div>
          <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
            Modo Tienda & Online
          </p>
          <h3 className="font-editorial text-2xl font-medium mt-0.5">
            Evaluar prenda antes de comprar
          </h3>
        </div>

        {/* Quick examples */}
        <div>
          <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-2">
            Probar escenario rápido
          </p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_EXAMPLES.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => {
                  setForm(ex.data);
                  setResult(null);
                }}
                className="text-xs px-2.5 py-1.5 bg-[#F7F4EE] hover:bg-[#EFECE5] border border-[#E1DBD1] rounded-sm text-left transition-colors"
              >
                {ex.label}
              </button>
            ))}
          </div>
        </div>

        {/* Store Camera + Gallery upload */}
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex items-center justify-center gap-2 p-3 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] rounded-sm cursor-pointer transition-colors text-xs font-medium">
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>Cámara en Tienda</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelect}
              className="hidden"
            />
          </label>
          <label className="flex items-center justify-center gap-2 p-3 border border-[#CFC8BC] bg-[#F6F3EC] hover:bg-[#EFECE5] text-[#141311] rounded-sm cursor-pointer transition-colors text-xs font-medium">
            <Upload className="w-3.5 h-3.5 shrink-0 text-[#6B655D]" />
            <span>Subir captura</span>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
          </label>
        </div>

        {previewUrl && (
          <div className="relative w-full h-44 rounded-sm overflow-hidden border border-[#E1DBD1] bg-[#EFECE5]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Vista previa prenda candidata"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-1">
              Nombre de la prenda
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm focus:outline-none focus:border-[#181614]"
              placeholder="Ej. Blazer azul marino desestructurado"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-1">
                Categoría
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({
                    ...form,
                    category: e.target.value as ShoppingCandidateInput["category"],
                  })
                }
                className="w-full px-3 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
              >
                <option value="top">Top / Polera / Camisa</option>
                <option value="bottom">Pantalón</option>
                <option value="outerwear">Capa / Abrigo / Blazer</option>
                <option value="footwear">Calzado</option>
                <option value="accessory">Accesorio</option>
              </select>
            </div>
            <div>
              <label className="block font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-1">
                Familia de color
              </label>
              <select
                value={form.colorFamily}
                onChange={(e) =>
                  setForm({
                    ...form,
                    colorFamily: e.target.value as ShoppingCandidateInput["colorFamily"],
                  })
                }
                className="w-full px-3 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
              >
                <option value="neutral">Neutro claro</option>
                <option value="dark_neutral">Neutro oscuro</option>
                <option value="earth">Tierra / Oliva / Espresso</option>
                <option value="cool">Frío sobrio</option>
                <option value="warm">Cálido</option>
                <option value="bright">Saturado / Vivo</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-1">
                Patrón
              </label>
              <select
                value={form.pattern}
                onChange={(e) =>
                  setForm({
                    ...form,
                    pattern: e.target.value as ShoppingCandidateInput["pattern"],
                  })
                }
                className="w-full px-2.5 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
              >
                <option value="solid">Liso</option>
                <option value="textured">Textura</option>
                <option value="striped">Rayas</option>
                <option value="checked">Cuadros</option>
                <option value="graphic">Gráfico</option>
              </select>
            </div>
            <div>
              <label className="block font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-1">
                Formalidad (1–5)
              </label>
              <input
                type="number"
                min={1}
                max={5}
                value={form.formality}
                onChange={(e) =>
                  setForm({ ...form, formality: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
              />
            </div>
            <div>
              <label className="block font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F] mb-1">
                Color
              </label>
              <input
                type="text"
                value={form.primaryColor}
                onChange={(e) =>
                  setForm({ ...form, primaryColor: e.target.value })
                }
                className="w-full px-2.5 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-4 bg-[#181614] hover:bg-[#2F2C28] text-[#F7F4EE] text-sm font-medium rounded-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4" />
          {loading ? "Analizando sinergia…" : "Criticar en contexto de mi closet"}
        </button>
      </form>

      {/* Right: Critique Result */}
      <div className="lg:col-span-7 bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 sm:p-6">
        {!result ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
            <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F] mb-2">
              Crítica Contextual
            </p>
            <h4 className="font-editorial text-3xl text-[#181614] mb-2">
              ¿Hace sentido en tu armario?
            </h4>
            <p className="text-sm text-[#6D675F] max-w-md leading-relaxed">
              Evaluamos cada prenda candidata contra tu inventario real, tu perfil
              calibrado, tu estatura de 1.88 m y tu transición actual de 97 kg a 85 kg.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E1DBD1]">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm font-technical text-xs uppercase tracking-wider ${
                      result.verdict === "comprar"
                        ? "bg-[#455240] text-[#F7F4EE]"
                        : result.verdict === "evaluar"
                        ? "bg-[#EFECE5] text-[#181614] border border-[#CFC8BC]"
                        : "bg-[#9E4B35] text-[#F7F4EE]"
                    }`}
                  >
                    {result.verdict === "comprar" && <Check className="w-3.5 h-3.5" />}
                    {result.verdict === "evaluar" && (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {result.verdict === "descartar" && <X className="w-3.5 h-3.5" />}
                    {result.verdict}
                  </span>
                  <span className="font-technical text-[11px] text-[#6D675F]">
                    Motor: {result.poweredBy}
                  </span>
                </div>
                <h4 className="font-editorial text-2xl sm:text-3xl font-medium">
                  {result.headline}
                </h4>
              </div>
              <div className="text-right">
                <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F]">
                  Sinergia
                </p>
                <p className="font-editorial text-4xl font-semibold leading-none">
                  {result.synergyScore}
                  <span className="text-lg text-[#6D675F]">/100</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
                <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#455240] mb-2">
                  A favor
                </p>
                <ul className="space-y-1.5 text-sm text-[#181614]">
                  {result.pros.map((p, idx) => (
                    <li key={idx} className="leading-snug">
                      • {p}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-3.5 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm">
                <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#9E4B35] mb-2">
                  Riesgos / Fricciones
                </p>
                {result.cons.length === 0 ? (
                  <p className="text-sm text-[#6D675F]">
                    Sin objeciones relevantes detectadas.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-sm text-[#181614]">
                    {result.cons.map((c, idx) => (
                      <li key={idx} className="leading-snug">
                        • {c}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 border border-[#E1DBD1] rounded-sm">
                <p className="font-technical uppercase tracking-[0.14em] text-[#6D675F] mb-1">
                  Calce 1.88 m
                </p>
                <p className="text-[#181614] leading-relaxed">{result.bodyFitAdvice}</p>
              </div>
              <div className="p-3 border border-[#E1DBD1] rounded-sm">
                <p className="font-technical uppercase tracking-[0.14em] text-[#6D675F] mb-1">
                  Transición 97 → 85 kg
                </p>
                <p className="text-[#181614] leading-relaxed">
                  {result.weightTransitionAdvice}
                </p>
              </div>
            </div>

            {result.suggestedOutfits.length > 0 && (
              <div>
                <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#6D675F] mb-2.5">
                  Combinaciones desbloqueadas en tu closet
                </p>
                <div className="space-y-2">
                  {result.suggestedOutfits.map((o, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#181614]">{o.title}</p>
                        <p className="text-xs text-[#6D675F]">
                          Con: {o.garments.map((g) => g.name).join(" + ")}
                        </p>
                      </div>
                      <span className="font-technical text-xs px-2 py-0.5 bg-[#FCFBF8] border border-[#DDD7CD] rounded-sm">
                        {o.score}% match
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#E1DBD1] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#6D675F]">
                {wishlistSaved
                  ? "Guardada en tu Wishlist dentro del Inventario."
                  : "¿Quieres guardarla como candidata para seguimiento?"}
              </p>
              <button
                type="button"
                onClick={handleSaveToWishlist}
                disabled={savingWishlist || wishlistSaved}
                className="px-4 py-2 bg-[#181614] hover:bg-[#2F2C28] text-[#F7F4EE] text-xs font-medium rounded-sm transition-colors disabled:opacity-50"
              >
                {wishlistSaved
                  ? "Guardada en Wishlist ✓"
                  : savingWishlist
                  ? "Guardando…"
                  : "Guardar en Wishlist"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
