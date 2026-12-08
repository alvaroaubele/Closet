"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Shirt,
  Network,
  Scissors,
  ShoppingBag,
  User,
  SlidersHorizontal,
  Plus,
  X,
  Trash2,
  CheckCircle2,
  Clock,
  RotateCw,
  Sparkles,
  Camera,
  Layers,
} from "lucide-react";
import type {
  BodyProfile,
  Garment,
  OutfitCombination,
  PairConnection,
  StyleProfile,
  WardrobeFile,
} from "@/lib/schema";
import {
  buildCompatibilityGraph,
  buildWardrobeAudit,
  generateOutfits,
  getOutfitsForGarment,
  type AuditReport,
} from "@/lib/compatibility";
import type { DollLayersManifest, DriveConfig, TryOnLook } from "@/lib/storage";
import { CompatibilityGraph } from "./CompatibilityGraph";
import { ProactiveStylistFeed } from "./ProactiveStylistFeed";
import { ShoppingCriticPanel } from "./ShoppingCriticPanel";
import { TryOnPanel } from "./TryOnPanel";
import { StyleCalibrator } from "./StyleCalibrator";

export interface AppStatePayload {
  wardrobe: WardrobeFile;
  style: StyleProfile;
  body: BodyProfile;
  drive: DriveConfig;
  tryOnLooks: TryOnLook[];
  dollLayers: DollLayersManifest;
  graph: PairConnection[];
  outfits: OutfitCombination[];
  audit: AuditReport;
  hasGeminiKey: boolean;
}

type TabKey = "wardrobe" | "graph" | "audit" | "critic" | "tryon" | "style";

const TABS: { key: TabKey; label: string; shortLabel: string; icon: typeof Shirt }[] = [
  { key: "wardrobe", label: "Inventario", shortLabel: "Closet", icon: Shirt },
  { key: "tryon", label: "Try-On 360°", shortLabel: "Try-On", icon: User },
  { key: "graph", label: "Grafo & Looks", shortLabel: "Grafo", icon: Network },
  { key: "critic", label: "Modo Tienda", shortLabel: "Tienda", icon: ShoppingBag },
  { key: "audit", label: "Auditoría", shortLabel: "Auditoría", icon: Scissors },
  { key: "style", label: "Estilo", shortLabel: "Estilo", icon: SlidersHorizontal },
];

const CATEGORY_LABELS: Record<string, string> = {
  all: "Todas",
  top: "Tops",
  bottom: "Pantalones",
  outerwear: "Capas",
  footwear: "Calzado",
  accessory: "Ropa Int.",
};

function parseInitialTab(tab?: string): TabKey {
  if (
    tab === "wardrobe" ||
    tab === "tryon" ||
    tab === "graph" ||
    tab === "critic" ||
    tab === "audit" ||
    tab === "style"
  ) {
    return tab;
  }
  return "wardrobe";
}

export function ClosetApp({
  initialState,
  initialTab,
}: {
  initialState: AppStatePayload;
  initialTab?: string;
}) {
  const [wardrobe, setWardrobe] = useState<WardrobeFile>(initialState.wardrobe);
  const [style, setStyle] = useState<StyleProfile>(initialState.style);
  const [body, setBody] = useState<BodyProfile>(initialState.body);
  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    parseInitialTab(initialTab)
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedGraphId, setSelectedGraphId] = useState<string | null>(null);
  const [inspectedGarmentId, setInspectedGarmentId] = useState<string | null>(null);
  const [tryOnCustomIds, setTryOnCustomIds] = useState<string[] | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add Garment form state
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<Garment["category"]>("top");
  const [newSubcategory, setNewSubcategory] = useState("shirt");
  const [newColor, setNewColor] = useState("Azul Marino");
  const [newHex, setNewHex] = useState("#1F2C3D");
  const [newColorFamily, setNewColorFamily] =
    useState<Garment["colorFamily"]>("dark_neutral");
  const [newFabric, setNewFabric] = useState("Algodón");
  const [newSize, setNewSize] = useState("L");
  const [newFormality, setNewFormality] = useState(3);
  const [savingGarment, setSavingGarment] = useState(false);

  // Derived graph, outfits & audit recalculated reactively (100% Vercel serverless-safe)
  const graph = useMemo(
    () => buildCompatibilityGraph(wardrobe.garments, style),
    [wardrobe.garments, style]
  );
  const outfits = useMemo(
    () => generateOutfits(wardrobe.garments, style),
    [wardrobe.garments, style]
  );
  const audit = useMemo(
    () => buildWardrobeAudit(wardrobe.garments, style, body),
    [wardrobe.garments, style, body]
  );

  const garmentMap = useMemo(
    () => new Map(wardrobe.garments.map((g) => [g.id, g])),
    [wardrobe.garments]
  );

  async function refreshFromServer() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as AppStatePayload;
        setWardrobe(next.wardrobe);
        setStyle(next.style);
        setBody(next.body);
      }
    } catch {
      // keep optimistic client state
    }
  }

  async function handleAddGarment(e: React.FormEvent) {
    e.preventDefault();
    setSavingGarment(true);
    const created: Garment = {
      id: `g-${Date.now().toString().slice(-5)}`,
      name: newName,
      category: newCategory,
      subcategory: newSubcategory,
      primaryColor: newColor,
      colorHex: newHex,
      colorFamily: newColorFamily,
      pattern: "solid",
      fabric: newFabric,
      fit: "regular",
      size: newSize,
      formality: newFormality,
      seasons: ["spring", "autumn", "winter"],
      condition: "excellent",
      status: "active",
      weightSensitive: newCategory === "bottom",
      batch: "manual",
      styleTags: [style.activePresetId],
      notes: "",
    };
    try {
      setWardrobe((prev) => ({
        ...prev,
        garments: [created, ...prev.garments],
      }));
      await fetch("/api/wardrobe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(created),
      });
      setNewName("");
      setShowAddModal(false);
    } finally {
      setSavingGarment(false);
    }
  }

  async function handleArchiveGarment(id: string) {
    setWardrobe((prev) => ({
      ...prev,
      garments: prev.garments.map((g) =>
        g.id === id ? { ...g, status: "archived" } : g
      ),
    }));
    await fetch("/api/wardrobe", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "archived" }),
    });
  }

  async function handleDeleteGarment(id: string) {
    setWardrobe((prev) => ({
      ...prev,
      garments: prev.garments.filter((g) => g.id !== id),
    }));
    await fetch(`/api/wardrobe?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  }

  function jumpToTryOnCombo(garmentIds: string[]) {
    setTryOnCustomIds(garmentIds);
    setInspectedGarmentId(null);
    setActiveTab("tryon");
  }

  const activePreset = style.presets.find((p) => p.id === style.activePresetId);
  const visibleGarments = wardrobe.garments.filter((g) => {
    if (g.status === "archived") return false;
    if (categoryFilter === "all") return true;
    return g.category === categoryFilter;
  });

  const inspectedGarment = inspectedGarmentId
    ? garmentMap.get(inspectedGarmentId) ?? null
    : null;
  const inspectedOutfits = useMemo(() => {
    if (!inspectedGarmentId) return [];
    return getOutfitsForGarment(inspectedGarmentId, wardrobe.garments, style);
  }, [inspectedGarmentId, wardrobe.garments, style]);

  const heroLook = initialState.tryOnLooks[0] ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F3EC] text-[#141311] pb-20 md:pb-12">
      {/* Top Editorial Header */}
      <header className="sticky top-0 z-30 bg-[#F6F3EC]/94 backdrop-blur-md border-b border-[#E3DDD3]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3 shrink-0">
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#141311] whitespace-nowrap">
              Closet Atelier
            </h1>
            <span className="hidden lg:inline font-technical text-[10px] uppercase tracking-[0.2em] text-[#6B655D] whitespace-nowrap">
              {activePreset?.name ?? "Smart-Casual"}
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-1" aria-label="Navegación principal">
            {TABS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[#141311] text-[#F6F3EC]"
                      : "text-[#6B655D] hover:text-[#141311] hover:bg-[#EFECE5]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/atelier"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FDFCFA] hover:bg-[#EFECE5] text-[#141311] border border-[#D8D1C5] text-xs font-medium rounded-sm whitespace-nowrap transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Atelier 2.5D</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] text-xs font-medium rounded-sm whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Prenda</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* TAB 1: EDITORIAL HERO + WARDROBE INVENTORY */}
        {activeTab === "wardrobe" && (
          <section className="space-y-8">
            {/* Editorial Atelier Hero (Native-RGBA Full-Body on 4K Travertine Stage) */}
            {heroLook && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 sm:p-7 items-center">
                <div className="md:col-span-4 lg:col-span-3">
                  <div className="relative aspect-[3/4] w-full overflow-hidden rounded-sm border border-[#E5DFD5] bg-[#EAE4DA]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/parallax/s2-scene-3840.webp"
                      alt="Atelier Mediterráneo"
                      className="absolute inset-0 z-0 w-full h-full object-cover"
                      style={{ objectPosition: "64% 50%" }}
                    />
                    <div
                      className="absolute left-1/2 -translate-x-1/2 z-[5]"
                      style={{
                        bottom: "3.4%",
                        width: "34%",
                        height: "4.4%",
                        background:
                          "radial-gradient(ellipse at center, rgba(28,24,20,0.34) 0%, rgba(28,24,20,0) 76%)",
                        filter: "blur(3px)",
                      }}
                    />
                    {initialState.dollLayers.bottom["b1-10"] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={initialState.dollLayers.bottom["b1-10"]}
                        alt="Chino Arena"
                        className="absolute inset-0 z-10 w-full h-full object-contain object-center"
                      />
                    )}
                    {initialState.dollLayers.shoe["b2-01"] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={initialState.dollLayers.shoe["b2-01"]}
                        alt="Botín Chukka"
                        className="absolute inset-0 z-20 w-full h-full object-contain object-center"
                      />
                    )}
                    {initialState.dollLayers.top["b1-08"] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={initialState.dollLayers.top["b1-08"]}
                        alt="Polera Negra"
                        className="absolute inset-0 z-30 w-full h-full object-contain object-center"
                      />
                    )}
                    <span className="absolute top-2.5 left-2.5 z-40 px-2 py-0.5 bg-[#141311]/85 text-[#F6F3EC] font-technical text-[10px] uppercase tracking-wider rounded-sm">
                      RGBA 2.5D
                    </span>
                  </div>
                </div>
                <div className="md:col-span-8 lg:col-span-9 space-y-5">
                  <div>
                    <p className="font-technical text-[11px] uppercase tracking-[0.2em] text-[#6B655D]">
                      Atelier Claro Editorial · {body.heightCm} cm · {body.currentWeightKg} →{" "}
                      {body.targetWeightKg} kg
                    </p>
                    <h2 className="font-editorial text-3xl sm:text-5xl font-medium tracking-tight leading-[1.08] mt-1">
                      Tu Armario Cápsula Vivo
                    </h2>
                    <p className="text-sm text-[#6B655D] mt-2 max-w-2xl leading-relaxed">
                      {wardrobe.garments.length} piezas reales catalogadas (Tandas 1 a 3
                      incluyendo tus 7 pares 46 EU y sistema de 3 capas con transparencia RGBA nativa).
                      Recorre el lookbook 2.5D en 4K o arma tus 1.960 combinaciones en vivo.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-4 max-w-md pt-1">
                    <div>
                      <p className="font-technical text-[10px] uppercase text-[#6B655D]">
                        Salud Cápsula
                      </p>
                      <p className="font-editorial text-2xl sm:text-3xl font-semibold">
                        {audit.capsuleHealthScore}/100
                      </p>
                    </div>
                    <div>
                      <p className="font-technical text-[10px] uppercase text-[#6B655D]">
                        Combos RGBA
                      </p>
                      <p className="font-editorial text-2xl sm:text-3xl font-semibold">
                        1.960
                      </p>
                    </div>
                    <div>
                      <p className="font-technical text-[10px] uppercase text-[#6B655D]">
                        Vínculos Grafo
                      </p>
                      <p className="font-editorial text-2xl sm:text-3xl font-semibold">
                        {graph.length}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setTryOnCustomIds(null);
                        setActiveTab("tryon");
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] text-xs font-medium rounded-sm transition-colors"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Abrir Probador SOTA (3 Capas)
                    </button>
                    <Link
                      href="/atelier"
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#455240] hover:bg-[#364132] text-[#F6F3EC] text-xs font-medium rounded-sm transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Experiencia Lookbook 2.5D 4K →
                    </Link>
                    <button
                      type="button"
                      onClick={() => setActiveTab("critic")}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F6F3EC] hover:bg-[#EFECE5] text-[#141311] border border-[#D8D1C5] text-xs font-medium rounded-sm transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Cámara en Tienda
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("graph")}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F6F3EC] hover:bg-[#EFECE5] text-[#141311] border border-[#D8D1C5] text-xs font-medium rounded-sm transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Explorar Grafo
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Proactive Style-Driven Visual Outfit Proposals */}
            <ProactiveStylistFeed
              style={style}
              garments={wardrobe.garments}
              outfits={outfits}
              dollLayers={initialState.dollLayers}
              onSelectStylePreset={async (presetId) => {
                const preset = style.presets.find((p) => p.id === presetId);
                if (!preset) return;
                const next: StyleProfile = {
                  ...style,
                  activePresetId: preset.id,
                  sliders: { ...preset.sliders },
                };
                setStyle(next);
                await fetch("/api/style", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(next),
                });
              }}
              onSelectSeason={async (season) => {
                const next: StyleProfile = { ...style, activeSeason: season };
                setStyle(next);
                await fetch("/api/style", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(next),
                });
              }}
              onTryOutfit={jumpToTryOnCombo}
            />

            {/* Category Filter Header */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6B655D]">
                  Catálogo Real · {visibleGarments.length} piezas
                </p>
                <h3 className="font-editorial text-3xl font-medium mt-0.5">
                  Toca una prenda para ver sus combinaciones
                </h3>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategoryFilter(key)}
                    className={`px-3 py-1.5 text-xs rounded-sm border transition-colors ${
                      categoryFilter === key
                        ? "bg-[#141311] text-[#F6F3EC] border-[#141311]"
                        : "bg-[#FDFCFA] text-[#6B655D] border-[#E3DDD3] hover:text-[#141311]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Editorial 4:5 Garment Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleGarments.map((garment) => {
                const linksCount = graph.filter(
                  (c) => c.sourceId === garment.id || c.targetId === garment.id
                ).length;

                return (
                  <article
                    key={garment.id}
                    onClick={() =>
                      garment.subcategory !== "underwear" &&
                      setInspectedGarmentId(garment.id)
                    }
                    className={`group bg-[#FDFCFA] border border-[#E3DDD3] hover:border-[#141311] rounded-sm overflow-hidden flex flex-col justify-between transition-all ${
                      garment.subcategory !== "underwear" ? "cursor-pointer" : ""
                    }`}
                  >
                    <div>
                      {garment.imageUrl && (
                        <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#F2EEE7] border-b border-[#EFECE5]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={garment.imageUrl}
                            alt={garment.name}
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          />
                          <div className="absolute top-3 left-3 flex gap-1.5">
                            {garment.status === "consider_remove" && (
                              <span className="font-technical text-[10px] uppercase px-2 py-0.5 bg-[#9E4B35] text-[#F6F3EC] rounded-sm">
                                Revisar
                              </span>
                            )}
                            {garment.weightSensitive && (
                              <span className="font-technical text-[10px] uppercase px-2 py-0.5 bg-[#141311]/80 text-[#F6F3EC] rounded-sm">
                                97→85 kg
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteGarment(garment.id);
                            }}
                            aria-label={`Eliminar ${garment.name}`}
                            className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 p-1.5 bg-[#FDFCFA]/90 text-[#6B655D] hover:text-[#9E4B35] rounded-sm transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-technical text-[10px] uppercase tracking-[0.15em] text-[#6B655D]">
                            {CATEGORY_LABELS[garment.category]} · {garment.size}
                          </span>
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-[#CFC8BC]"
                            style={{ backgroundColor: garment.colorHex }}
                            title={garment.primaryColor}
                          />
                        </div>
                        <h4 className="font-editorial text-xl font-medium leading-snug text-[#141311]">
                          {garment.name}
                        </h4>
                        {garment.notes && (
                          <p className="text-xs text-[#6B655D] leading-relaxed line-clamp-2">
                            {garment.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 py-3 border-t border-[#EFECE5] flex items-center justify-between gap-2">
                      <span className="font-technical text-[10px] text-[#6B655D]">
                        Formalidad {garment.formality}/5
                      </span>
                      {garment.subcategory !== "underwear" ? (
                        <span className="font-technical text-[11px] text-[#141311] underline underline-offset-4">
                          Ver combinaciones ({linksCount}) →
                        </span>
                      ) : (
                        <span className="font-technical text-[10px] text-[#6B655D]">
                          Base interior
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 2: TRY-ON 360° & MIX & MATCH */}
        {activeTab === "tryon" && (
          <TryOnPanel
            body={body}
            garments={wardrobe.garments}
            outfits={outfits}
            tryOnLooks={initialState.tryOnLooks}
            dollLayers={initialState.dollLayers}
            style={style}
            initialCustomIds={tryOnCustomIds}
            onBodySaved={async (updated) => {
              setBody(updated);
            }}
          />
        )}

        {/* TAB 3: COMPATIBILITY GRAPH & OUTFITS */}
        {activeTab === "graph" && (
          <section className="space-y-8">
            <CompatibilityGraph
              garments={wardrobe.garments}
              connections={graph}
              style={style}
              selectedId={selectedGraphId}
              onSelect={setSelectedGraphId}
              onTryCombination={jumpToTryOnCombo}
            />

            <div>
              <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6B655D]">
                Lookbook Completo ({outfits.length})
              </p>
              <h3 className="font-editorial text-3xl font-medium mt-0.5 mb-4">
                Combinaciones Óptimas Generadas
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {outfits.map((outfit) => (
                  <div
                    key={outfit.id}
                    className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2 mb-2">
                        <span className="font-technical text-[10px] uppercase tracking-[0.15em] text-[#6B655D]">
                          {outfit.occasion}
                        </span>
                        <span className="font-technical text-xs font-medium text-[#455240]">
                          {outfit.score}%
                        </span>
                      </div>
                      <h4 className="font-editorial text-xl font-medium mb-3">
                        {outfit.title}
                      </h4>
                      <div className="grid grid-cols-3 gap-2">
                        {outfit.garmentIds.map((gid) => {
                          const g = garmentMap.get(gid);
                          if (!g) return null;
                          return (
                            <div key={gid} className="space-y-1">
                              {g.imageUrl && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={g.imageUrl}
                                  alt={g.name}
                                  className="w-full aspect-square object-cover rounded-sm border border-[#E5DFD5]"
                                />
                              )}
                              <p className="text-[10px] text-[#6B655D] truncate">
                                {g.name}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => jumpToTryOnCombo(outfit.garmentIds)}
                      className="w-full py-2 text-xs font-medium bg-[#F6F3EC] hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#DDD7CD] rounded-sm transition-colors"
                    >
                      Probar en Armador →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: SHOPPING CRITIC WITH STORE CAMERA */}
        {activeTab === "critic" && (
          <ShoppingCriticPanel
            garments={wardrobe.garments}
            style={style}
            body={body}
            onSavedWishlist={refreshFromServer}
          />
        )}

        {/* TAB 5: AUDIT */}
        {activeTab === "audit" && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#E3DDD3]">
              <div>
                <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6B655D]">
                  Curaduría Activa · {activePreset?.name}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-medium mt-0.5">
                  Qué Eliminar y Qué Añadir
                </h2>
              </div>
              <div className="text-right">
                <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
                  Salud del Cápsula
                </p>
                <p className="font-editorial text-4xl font-semibold leading-none">
                  {audit.capsuleHealthScore}
                  <span className="text-lg text-[#6B655D]">/100</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 sm:p-6">
                <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#9E4B35] mb-1">
                  Depuración / Restauración
                </p>
                <h3 className="font-editorial text-2xl font-medium mb-4">
                  Revisar o Separar ({audit.eliminateCandidates.length})
                </h3>

                {audit.eliminateCandidates.length === 0 ? (
                  <p className="text-sm text-[#6B655D]">
                    Tu inventario activo está completamente alineado con tu estilo.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {audit.eliminateCandidates.map((item) => (
                      <div
                        key={item.garment.id}
                        className="p-3.5 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm flex items-start gap-3"
                      >
                        {item.garment.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.garment.imageUrl}
                            alt={item.garment.name}
                            className="w-12 h-14 object-cover rounded-sm border border-[#DDD7CD] shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-medium text-[#141311]">
                              {item.garment.name}
                            </h4>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => jumpToTryOnCombo([item.garment.id])}
                                className="font-technical text-[10px] uppercase px-2.5 py-1 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] rounded-sm transition-colors"
                              >
                                Probar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleArchiveGarment(item.garment.id)}
                                className="font-technical text-[10px] uppercase px-2.5 py-1 bg-[#FDFCFA] hover:bg-[#9E4B35] hover:text-[#F6F3EC] border border-[#D8D1C5] rounded-sm transition-colors"
                              >
                                Archivar
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-[#6B655D] mt-1 leading-relaxed">
                            {item.reason}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 sm:p-6">
                <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#455240] mb-1">
                  Brechas de Alto Impacto
                </p>
                <h3 className="font-editorial text-2xl font-medium mb-4">
                  Qué Añadir (Calibrado a 97 → 85 kg)
                </h3>

                <div className="space-y-3">
                  {audit.gapRecommendations.map((gap, idx) => (
                    <div
                      key={idx}
                      className="p-4 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm"
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <h4 className="text-sm font-medium text-[#141311]">
                          {gap.title}
                        </h4>
                        <span
                          className={`inline-flex items-center gap-1 font-technical text-[10px] uppercase px-2 py-0.5 rounded-sm shrink-0 ${
                            gap.timing === "ahora"
                              ? "bg-[#455240] text-[#F6F3EC]"
                              : "bg-[#EFECE5] text-[#6B655D] border border-[#D8D1C5]"
                          }`}
                        >
                          {gap.timing === "ahora" ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Ahora
                            </>
                          ) : (
                            <>
                              <Clock className="w-3 h-3" /> En ~85 kg
                            </>
                          )}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#141311] mb-1">
                        {gap.impact}
                      </p>
                      <p className="text-xs text-[#6B655D] leading-relaxed">
                        {gap.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 6: STYLE CALIBRATOR */}
        {activeTab === "style" && (
          <StyleCalibrator
            style={style}
            onSaved={async (next) => {
              setStyle(next);
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FDFCFA]/95 backdrop-blur-md border-t border-[#E3DDD3] px-2 py-1.5"
        aria-label="Navegación móvil"
      >
        <div className="grid grid-cols-6 gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex flex-col items-center justify-center py-1 rounded-sm transition-colors ${
                  active ? "text-[#141311] font-semibold" : "text-[#6B655D]"
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="text-[10px] leading-none">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Garment Combination Drawer ("Elegir una prenda y ver combinaciones") */}
      {inspectedGarment && (
        <div
          className="fixed inset-0 z-50 bg-[#141311]/55 backdrop-blur-[2px] flex justify-end"
          onClick={() => setInspectedGarmentId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#FDFCFA] h-full overflow-y-auto p-6 border-l border-[#E3DDD3] space-y-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E3DDD3]">
              <div>
                <p className="font-technical text-[10px] uppercase tracking-[0.18em] text-[#6B655D]">
                  {CATEGORY_LABELS[inspectedGarment.category]} · {inspectedGarment.size}
                </p>
                <h3 className="font-editorial text-2xl sm:text-3xl font-medium">
                  {inspectedGarment.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedGarmentId(null)}
                className="p-1.5 text-[#6B655D] hover:text-[#141311]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectedGarment.imageUrl && (
              <div className="aspect-[4/4] w-full max-h-64 overflow-hidden rounded-sm border border-[#E5DFD5] bg-[#F6F3EC]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={inspectedGarment.imageUrl}
                  alt={inspectedGarment.name}
                  className="w-full h-full object-contain"
                />
              </div>
            )}

            <p className="text-xs text-[#6B655D] leading-relaxed">
              {inspectedGarment.notes}
            </p>

            <div className="space-y-3">
              <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#141311]">
                Combinaciones donde esta prenda encaja ({inspectedOutfits.length})
              </p>

              {inspectedOutfits.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#9E4B35] bg-[#9E4B35]/5 border border-[#9E4B35]/20 p-3 rounded-sm">
                    Esta prenda no tiene combinaciones fuertes bajo tu estilo activo, pero igual puedes probar cómo se ve puesta en el armador por capas.
                  </p>
                  {inspectedGarment.subcategory !== "underwear" && (
                    <button
                      type="button"
                      onClick={() => jumpToTryOnCombo([inspectedGarment.id])}
                      className="w-full py-2.5 text-xs font-medium bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] rounded-sm transition-colors"
                    >
                      Probar esta prenda en Try-On →
                    </button>
                  )}
                </div>
              ) : (
                inspectedOutfits.map((o) => (
                  <div
                    key={o.id}
                    className="p-3.5 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{o.occasion}</span>
                      <span className="font-technical text-[#455240] font-semibold">
                        {o.score}% match
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {o.garmentIds.map((gid) => {
                        const g = garmentMap.get(gid);
                        if (!g) return null;
                        return (
                          <div key={gid} className="space-y-1">
                            {g.imageUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={g.imageUrl}
                                alt={g.name}
                                className="w-full aspect-square object-cover rounded-sm border border-[#DDD7CD]"
                              />
                            )}
                            <p className="text-[10px] text-[#6B655D] truncate">
                              {g.name}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToTryOnCombo(o.garmentIds)}
                      className="w-full py-1.5 text-xs font-medium bg-[#141311] text-[#F6F3EC] rounded-sm hover:bg-[#2F2C28] transition-colors"
                    >
                      Probar esta combinación en Try-On →
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Garment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#141311]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleAddGarment}
            className="w-full max-w-md bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E3DDD3] pb-3">
              <h3 className="font-editorial text-2xl font-medium">
                Añadir Prenda Manual
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-[#6B655D] hover:text-[#141311]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                Nombre
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Sobrecamisa Lana Merino Marino"
                className="w-full px-3 py-2 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                  Categoría
                </label>
                <select
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as Garment["category"])
                  }
                  className="w-full px-3 py-2 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                >
                  <option value="top">Top</option>
                  <option value="bottom">Pantalón</option>
                  <option value="outerwear">Capa / Abrigo</option>
                  <option value="footwear">Calzado</option>
                  <option value="accessory">Accesorio</option>
                </select>
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                  Subcategoría
                </label>
                <input
                  type="text"
                  value={newSubcategory}
                  onChange={(e) => setNewSubcategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                  Color
                </label>
                <input
                  type="text"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                />
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                  Muestra
                </label>
                <input
                  type="color"
                  value={newHex}
                  onChange={(e) => setNewHex(e.target.value)}
                  className="w-full h-[38px] p-1 bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm cursor-pointer"
                />
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                  Familia
                </label>
                <select
                  value={newColorFamily}
                  onChange={(e) =>
                    setNewColorFamily(e.target.value as Garment["colorFamily"])
                  }
                  className="w-full px-2 py-2 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                >
                  <option value="neutral">Neutro</option>
                  <option value="dark_neutral">Oscuro</option>
                  <option value="earth">Tierra</option>
                  <option value="cool">Frío</option>
                  <option value="warm">Cálido</option>
                  <option value="bright">Vivo</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                  Tejido
                </label>
                <input
                  type="text"
                  value={newFabric}
                  onChange={(e) => setNewFabric(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                />
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                  Talla
                </label>
                <input
                  type="text"
                  value={newSize}
                  onChange={(e) => setNewSize(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                />
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6B655D] mb-1">
                  Formalidad
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={newFormality}
                  onChange={(e) => setNewFormality(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm bg-[#F6F3EC] border border-[#DDD7CD] rounded-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs text-[#6B655D] hover:text-[#141311]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGarment}
                className="px-5 py-2 bg-[#141311] hover:bg-[#2F2C28] text-[#F6F3EC] text-xs font-medium rounded-sm"
              >
                {savingGarment ? "Guardando…" : "Guardar prenda"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
