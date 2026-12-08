"use client";

import { useState } from "react";
import {
  Shirt,
  Network,
  Scissors,
  ShoppingBag,
  User,
  SlidersHorizontal,
  Plus,
  ExternalLink,
  X,
  Trash2,
  CheckCircle2,
  Clock,
} from "lucide-react";
import type {
  BodyProfile,
  Garment,
  OutfitCombination,
  PairConnection,
  StyleProfile,
  WardrobeFile,
} from "@/lib/schema";
import type { AuditReport } from "@/lib/compatibility";
import type { DriveConfig, TryOnLook } from "@/lib/storage";
import { CompatibilityGraph } from "./CompatibilityGraph";
import { ShoppingCriticPanel } from "./ShoppingCriticPanel";
import { TryOnPanel } from "./TryOnPanel";
import { StyleCalibrator } from "./StyleCalibrator";

export interface AppStatePayload {
  wardrobe: WardrobeFile;
  style: StyleProfile;
  body: BodyProfile;
  drive: DriveConfig;
  tryOnLooks: TryOnLook[];
  graph: PairConnection[];
  outfits: OutfitCombination[];
  audit: AuditReport;
  hasGeminiKey: boolean;
}

type TabKey = "wardrobe" | "graph" | "audit" | "critic" | "tryon" | "style";

const TABS: { key: TabKey; label: string; shortLabel: string; icon: typeof Shirt }[] = [
  { key: "wardrobe", label: "Inventario", shortLabel: "Closet", icon: Shirt },
  { key: "graph", label: "Grafo & Looks", shortLabel: "Outfits", icon: Network },
  { key: "audit", label: "Auditoría", shortLabel: "Depurar", icon: Scissors },
  { key: "critic", label: "Modo Tienda", shortLabel: "Tienda", icon: ShoppingBag },
  { key: "tryon", label: "Try-On & Medidas", shortLabel: "Try-On", icon: User },
  { key: "style", label: "Estilo", shortLabel: "Estilo", icon: SlidersHorizontal },
];

const CATEGORY_LABELS: Record<string, string> = {
  all: "Todas",
  top: "Tops",
  bottom: "Pantalones",
  outerwear: "Capas",
  footwear: "Calzado",
  accessory: "Accesorios",
};

export function ClosetApp({ initialState }: { initialState: AppStatePayload }) {
  const [state, setState] = useState<AppStatePayload>(initialState);
  const [activeTab, setActiveTab] = useState<TabKey>("wardrobe");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedGarmentId, setSelectedGarmentId] = useState<string | null>(null);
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

  async function refreshState() {
    const res = await fetch("/api/state", { cache: "no-store" });
    if (res.ok) {
      const next = (await res.json()) as AppStatePayload;
      setState(next);
    }
  }

  async function handleAddGarment(e: React.FormEvent) {
    e.preventDefault();
    setSavingGarment(true);
    try {
      await fetch("/api/wardrobe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
          styleTags: [state.style.activePresetId],
          notes: "",
        }),
      });
      setNewName("");
      setShowAddModal(false);
      await refreshState();
    } finally {
      setSavingGarment(false);
    }
  }

  async function handleArchiveGarment(id: string) {
    await fetch("/api/wardrobe", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "archived" }),
    });
    await refreshState();
  }

  async function handleDeleteGarment(id: string) {
    await fetch(`/api/wardrobe?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await refreshState();
  }

  const activePreset = state.style.presets.find(
    (p) => p.id === state.style.activePresetId
  );

  const visibleGarments = state.wardrobe.garments.filter((g) => {
    if (g.status === "archived") return false;
    if (categoryFilter === "all") return true;
    return g.category === categoryFilter;
  });

  const garmentMap = new Map(state.wardrobe.garments.map((g) => [g.id, g]));

  const inboxUrl = `https://drive.google.com/drive/folders/${state.drive.folders.inbox}`;

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-8">
      {/* Top Editorial Header */}
      <header className="sticky top-0 z-30 bg-[#F7F4EE]/95 backdrop-blur-sm border-b border-[#E1DBD1]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3 shrink-0">
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#181614] whitespace-nowrap">
              Closet Atelier
            </h1>
            <span className="hidden lg:inline font-technical text-[10px] uppercase tracking-[0.18em] text-[#6D675F] whitespace-nowrap">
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
                      ? "bg-[#181614] text-[#F7F4EE]"
                      : "text-[#6D675F] hover:text-[#181614] hover:bg-[#EFECE5]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#181614] hover:bg-[#2F2C28] text-[#F7F4EE] text-xs font-medium rounded-sm whitespace-nowrap transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Prenda</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Drive Inbox Banner when using sample data */}
        {state.wardrobe.meta.isSampleData && (
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-[#EFECE5] border border-[#DDD7CD] rounded-sm">
            <div>
              <p className="font-technical text-[10px] uppercase tracking-[0.18em] text-[#6D675F]">
                Tanda 0 · Catálogo Base de Muestra
              </p>
              <p className="text-sm text-[#181614] mt-0.5">
                Sube tu primera tanda de fotos a{" "}
                <span className="font-medium">Closet Project / 01_inbox</span> en
                Google Drive y la procesamos automáticamente para reemplazar estos
                ejemplos.
              </p>
            </div>
            <a
              href={inboxUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FCFBF8] hover:bg-[#181614] hover:text-[#F7F4EE] border border-[#CFC8BC] text-xs font-medium rounded-sm transition-colors shrink-0"
            >
              <span>Abrir 01_inbox en Drive</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* TAB 1: WARDROBE INVENTORY */}
        {activeTab === "wardrobe" && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
                  Archivo Vivo · {visibleGarments.length} prendas · Salud{" "}
                  {state.audit.capsuleHealthScore}/100
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-medium mt-0.5">
                  Inventario y Conexiones
                </h2>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategoryFilter(key)}
                    className={`px-3 py-1.5 text-xs rounded-sm border transition-colors ${
                      categoryFilter === key
                        ? "bg-[#181614] text-[#F7F4EE] border-[#181614]"
                        : "bg-[#FCFBF8] text-[#6D675F] border-[#E1DBD1] hover:text-[#181614]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleGarments.map((garment) => {
                const linksCount = state.graph.filter(
                  (c) => c.sourceId === garment.id || c.targetId === garment.id
                ).length;

                return (
                  <article
                    key={garment.id}
                    className="group bg-[#FCFBF8] border border-[#E1DBD1] hover:border-[#181614] rounded-sm p-5 flex flex-col justify-between transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div className="flex items-center gap-3">
                          <span
                            className="w-8 h-8 rounded-full border border-[#D4CDC2] shrink-0"
                            style={{ backgroundColor: garment.colorHex }}
                            title={garment.primaryColor}
                          />
                          <div>
                            <p className="font-technical text-[10px] uppercase tracking-[0.15em] text-[#6D675F]">
                              {CATEGORY_LABELS[garment.category]} · {garment.size}
                            </p>
                            <h3 className="font-editorial text-xl font-medium leading-snug text-[#181614]">
                              {garment.name}
                            </h3>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteGarment(garment.id)}
                          aria-label={`Eliminar ${garment.name}`}
                          className="opacity-0 group-hover:opacity-100 p-1 text-[#6D675F] hover:text-[#9E4B35] transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {garment.imageUrl && (
                        <div className="mb-4 aspect-[4/3] w-full overflow-hidden rounded-sm bg-[#EFECE5] border border-[#E6E0D6]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={garment.imageUrl}
                            alt={garment.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      <dl className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-xs border-t border-[#EFECE5] pt-3">
                        <div>
                          <dt className="font-technical text-[10px] uppercase text-[#6D675F]">
                            Tejido
                          </dt>
                          <dd className="text-[#181614] truncate">{garment.fabric}</dd>
                        </div>
                        <div>
                          <dt className="font-technical text-[10px] uppercase text-[#6D675F]">
                            Formalidad
                          </dt>
                          <dd className="font-technical text-[#181614]">
                            {garment.formality}/5 · {garment.fit}
                          </dd>
                        </div>
                      </dl>

                      {garment.notes && (
                        <p className="text-xs text-[#6D675F] mt-3 leading-relaxed">
                          {garment.notes}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#EFECE5] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {garment.status === "consider_remove" && (
                          <span className="font-technical text-[10px] uppercase px-2 py-0.5 bg-[#9E4B35]/10 text-[#9E4B35] rounded-sm">
                            Revisar
                          </span>
                        )}
                        {garment.weightSensitive && (
                          <span className="font-technical text-[10px] uppercase px-2 py-0.5 bg-[#EFECE5] text-[#6D675F] rounded-sm">
                            97→85 kg
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGarmentId(garment.id);
                          setActiveTab("graph");
                        }}
                        className="font-technical text-[11px] text-[#181614] underline underline-offset-4 hover:opacity-70"
                      >
                        {linksCount} conexiones →
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 2: COMPATIBILITY GRAPH & OUTFITS */}
        {activeTab === "graph" && (
          <section className="space-y-8">
            <CompatibilityGraph
              garments={state.wardrobe.garments}
              connections={state.graph}
              selectedId={selectedGarmentId}
              onSelect={setSelectedGarmentId}
            />

            <div>
              <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
                Combinaciones Óptimas ({state.outfits.length})
              </p>
              <h3 className="font-editorial text-3xl font-medium mt-0.5 mb-4">
                Lookbook Generado del Armario
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {state.outfits.map((outfit) => (
                  <div
                    key={outfit.id}
                    className="bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2 mb-2">
                        <span className="font-technical text-[10px] uppercase tracking-[0.15em] text-[#6D675F]">
                          {outfit.occasion}
                        </span>
                        <span className="font-technical text-xs font-medium text-[#455240]">
                          {outfit.score}%
                        </span>
                      </div>
                      <h4 className="font-editorial text-xl font-medium mb-3">
                        {outfit.title}
                      </h4>
                      <ul className="space-y-1.5 mb-4">
                        {outfit.garmentIds.map((gid) => {
                          const g = garmentMap.get(gid);
                          if (!g) return null;
                          return (
                            <li
                              key={gid}
                              className="flex items-center gap-2 text-xs text-[#181614]"
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-[#CFC8BC] shrink-0"
                                style={{ backgroundColor: g.colorHex }}
                              />
                              <span className="truncate">{g.name}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <p className="text-xs text-[#6D675F] pt-3 border-t border-[#EFECE5]">
                      {outfit.rationale}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: AUDIT (ELIMINATE / ADD) */}
        {activeTab === "audit" && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#E1DBD1]">
              <div>
                <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
                  Curaduría Activa · {activePreset?.name}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-medium mt-0.5">
                  Qué Eliminar y Qué Añadir
                </h2>
              </div>
              <div className="text-right">
                <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F]">
                  Salud del Cápsula
                </p>
                <p className="font-editorial text-4xl font-semibold leading-none">
                  {state.audit.capsuleHealthScore}
                  <span className="text-lg text-[#6D675F]">/100</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Eliminate */}
              <div className="bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 sm:p-6">
                <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#9E4B35] mb-1">
                  Depuración
                </p>
                <h3 className="font-editorial text-2xl font-medium mb-4">
                  Candidatas a Eliminar ({state.audit.eliminateCandidates.length})
                </h3>

                {state.audit.eliminateCandidates.length === 0 ? (
                  <p className="text-sm text-[#6D675F]">
                    Tu inventario activo está completamente alineado con tu estilo
                    calibrado.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {state.audit.eliminateCandidates.map((item) => (
                      <div
                        key={item.garment.id}
                        className="p-4 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-4 h-4 rounded-full border border-[#CFC8BC] shrink-0"
                              style={{ backgroundColor: item.garment.colorHex }}
                            />
                            <h4 className="text-sm font-medium text-[#181614]">
                              {item.garment.name}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleArchiveGarment(item.garment.id)}
                            className="font-technical text-[10px] uppercase px-2.5 py-1 bg-[#FCFBF8] hover:bg-[#9E4B35] hover:text-[#F7F4EE] border border-[#D8D1C5] rounded-sm transition-colors shrink-0"
                          >
                            Archivar
                          </button>
                        </div>
                        <p className="text-xs text-[#6D675F] mt-2 leading-relaxed">
                          {item.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Gaps / Add */}
              <div className="bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 sm:p-6">
                <p className="font-technical text-[11px] uppercase tracking-[0.16em] text-[#455240] mb-1">
                  Brechas de Alto Impacto
                </p>
                <h3 className="font-editorial text-2xl font-medium mb-4">
                  Qué Añadir (Calibrado a 97 → 85 kg)
                </h3>

                <div className="space-y-3">
                  {state.audit.gapRecommendations.map((gap, idx) => (
                    <div
                      key={idx}
                      className="p-4 bg-[#F7F4EE] border border-[#E6E0D6] rounded-sm"
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <h4 className="text-sm font-medium text-[#181614]">
                          {gap.title}
                        </h4>
                        <span
                          className={`inline-flex items-center gap-1 font-technical text-[10px] uppercase px-2 py-0.5 rounded-sm shrink-0 ${
                            gap.timing === "ahora"
                              ? "bg-[#455240] text-[#F7F4EE]"
                              : "bg-[#EFECE5] text-[#6D675F] border border-[#D8D1C5]"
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
                      <p className="text-xs font-medium text-[#181614] mb-1">
                        {gap.impact}
                      </p>
                      <p className="text-xs text-[#6D675F] leading-relaxed">
                        {gap.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: SHOPPING CRITIC */}
        {activeTab === "critic" && (
          <ShoppingCriticPanel
            garments={state.wardrobe.garments}
            style={state.style}
            body={state.body}
            onSavedWishlist={refreshState}
          />
        )}

        {/* TAB 5: TRY-ON & BODY PROFILE */}
        {activeTab === "tryon" && (
          <TryOnPanel
            body={state.body}
            garments={state.wardrobe.garments}
            outfits={state.outfits}
            tryOnLooks={state.tryOnLooks}
            onBodySaved={refreshState}
          />
        )}

        {/* TAB 6: STYLE CALIBRATOR */}
        {activeTab === "style" && (
          <StyleCalibrator style={state.style} onSaved={refreshState} />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FCFBF8]/95 backdrop-blur-sm border-t border-[#E1DBD1] px-2 py-1.5"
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
                  active ? "text-[#181614] font-semibold" : "text-[#6D675F]"
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="text-[10px] leading-none">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Add Garment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#181614]/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleAddGarment}
            className="w-full max-w-md bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E1DBD1] pb-3">
              <h3 className="font-editorial text-2xl font-medium">
                Añadir Prenda Manual
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-[#6D675F] hover:text-[#181614]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                Nombre
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Sweater Merino Cuello Redondo"
                className="w-full px-3 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                  Categoría
                </label>
                <select
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as Garment["category"])
                  }
                  className="w-full px-3 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                >
                  <option value="top">Top</option>
                  <option value="bottom">Pantalón</option>
                  <option value="outerwear">Capa / Abrigo</option>
                  <option value="footwear">Calzado</option>
                  <option value="accessory">Accesorio</option>
                </select>
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                  Subcategoría
                </label>
                <input
                  type="text"
                  value={newSubcategory}
                  onChange={(e) => setNewSubcategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                  Color
                </label>
                <input
                  type="text"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                />
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                  Muestra
                </label>
                <input
                  type="color"
                  value={newHex}
                  onChange={(e) => setNewHex(e.target.value)}
                  className="w-full h-[38px] p-1 bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm cursor-pointer"
                />
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                  Familia
                </label>
                <select
                  value={newColorFamily}
                  onChange={(e) =>
                    setNewColorFamily(e.target.value as Garment["colorFamily"])
                  }
                  className="w-full px-2 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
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
                <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                  Tejido
                </label>
                <input
                  type="text"
                  value={newFabric}
                  onChange={(e) => setNewFabric(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                />
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                  Talla
                </label>
                <input
                  type="text"
                  value={newSize}
                  onChange={(e) => setNewSize(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                />
              </div>
              <div>
                <label className="block font-technical text-[10px] uppercase text-[#6D675F] mb-1">
                  Formalidad
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={newFormality}
                  onChange={(e) => setNewFormality(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm bg-[#F7F4EE] border border-[#DDD7CD] rounded-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs text-[#6D675F] hover:text-[#181614]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGarment}
                className="px-5 py-2 bg-[#181614] hover:bg-[#2F2C28] text-[#F7F4EE] text-xs font-medium rounded-sm"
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
