"use client";

import { useMemo } from "react";
import { getOutfitsForGarment } from "@/lib/compatibility";
import type { Garment, PairConnection, StyleProfile } from "@/lib/schema";

interface CompatibilityGraphProps {
  garments: Garment[];
  connections: PairConnection[];
  style: StyleProfile;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onTryCombination?: (garmentIds: string[]) => void;
}

const CATEGORY_LABELS: Record<Garment["category"], string> = {
  top: "Top",
  bottom: "Pantalón",
  outerwear: "Capa",
  footwear: "Calzado",
  accessory: "Accesorio",
};

export function CompatibilityGraph({
  garments,
  connections,
  style,
  selectedId,
  onSelect,
  onTryCombination,
}: CompatibilityGraphProps) {
  const activeGarments = useMemo(
    () =>
      garments.filter(
        (g) => g.status !== "archived" && g.subcategory !== "underwear"
      ),
    [garments]
  );

  // Organize into 3 crisp architectural columns: Tops | Bottoms | Footwear & Outerwear
  const columns = useMemo(() => {
    const tops = activeGarments.filter((g) => g.category === "top");
    const bottoms = activeGarments.filter((g) => g.category === "bottom");
    const footwearAndLayers = activeGarments.filter(
      (g) => g.category === "footwear" || g.category === "outerwear"
    );
    return [
      { title: "TOPS", x: 115, items: tops },
      { title: "PANTALONES", x: 370, items: bottoms },
      { title: "CALZADO & CAPAS", x: 625, items: footwearAndLayers },
    ];
  }, [activeGarments]);

  const maxColItems = Math.max(
    4,
    ...columns.map((c) => c.items.length)
  );
  const svgWidth = 740;
  const rowHeight = 64;
  const topPad = 62;
  const svgHeight = Math.max(360, topPad + maxColItems * rowHeight + 28);

  const nodeMap = useMemo(() => {
    const map = new Map<string, { garment: Garment; x: number; y: number }>();
    for (const col of columns) {
      const colHeight = col.items.length * rowHeight;
      const startY = topPad + (maxColItems * rowHeight - colHeight) / 2 + rowHeight / 2;
      col.items.forEach((g, idx) => {
        map.set(g.id, {
          garment: g,
          x: col.x,
          y: startY + idx * rowHeight,
        });
      });
    }
    return map;
  }, [columns, maxColItems]);

  const selectedLinks = useMemo(() => {
    if (!selectedId) return [];
    return connections
      .filter((c) => c.sourceId === selectedId || c.targetId === selectedId)
      .sort((a, b) => b.score - a.score);
  }, [connections, selectedId]);

  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedId) {
      set.add(selectedId);
      for (const link of selectedLinks) {
        set.add(link.sourceId);
        set.add(link.targetId);
      }
    }
    return set;
  }, [selectedId, selectedLinks]);

  const selectedGarment = selectedId ? nodeMap.get(selectedId)?.garment : null;

  const selectedOutfits = useMemo(() => {
    if (!selectedId) return [];
    return getOutfitsForGarment(selectedId, garments, style);
  }, [selectedId, garments, style]);

  const garmentLookup = useMemo(
    () => new Map(garments.map((g) => [g.id, g])),
    [garments]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: 3-Column Architectural Bézier Graph */}
      <div className="lg:col-span-8 bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6B655D]">
              Arquitectura de Sinergia · 3 Columnas
            </p>
            <h3 className="font-editorial text-2xl sm:text-3xl font-medium text-[#141311]">
              Grafo de Combinaciones
            </h3>
          </div>
          {selectedId && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="font-technical text-xs underline underline-offset-4 text-[#6B655D] hover:text-[#141311]"
            >
              Limpiar selección
            </button>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[600px] h-auto select-none"
            role="img"
            aria-label="Grafo por columnas de compatibilidad entre prendas"
          >
            {/* Column Headers & Subtle Guides */}
            {columns.map((col) => (
              <g key={col.title}>
                <text
                  x={col.x}
                  y={26}
                  textAnchor="middle"
                  className="fill-[#6B655D] font-technical text-[10px] tracking-[0.2em]"
                >
                  {col.title}
                </text>
                <line
                  x1={col.x}
                  y1={40}
                  x2={col.x}
                  y2={svgHeight - 16}
                  stroke="#EFECE5"
                  strokeDasharray="2 5"
                  strokeWidth="1"
                />
              </g>
            ))}

            {/* Cubic Bézier Silk Ribbons */}
            {connections.map((edge) => {
              const a = nodeMap.get(edge.sourceId);
              const b = nodeMap.get(edge.targetId);
              if (!a || !b) return null;

              const [left, right] = a.x <= b.x ? [a, b] : [b, a];
              const isHighlighted =
                !selectedId ||
                edge.sourceId === selectedId ||
                edge.targetId === selectedId;

              const dx = Math.abs(right.x - left.x) * 0.45;
              const d = `M ${left.x} ${left.y} C ${left.x + dx} ${left.y}, ${
                right.x - dx
              } ${right.y}, ${right.x} ${right.y}`;

              return (
                <path
                  key={`${edge.sourceId}-${edge.targetId}`}
                  d={d}
                  fill="none"
                  stroke={
                    selectedId && isHighlighted
                      ? "#141311"
                      : edge.score >= 82
                      ? "#455240"
                      : "#A9A195"
                  }
                  strokeWidth={
                    selectedId && isHighlighted
                      ? 2.2
                      : edge.score >= 82
                      ? 1.5
                      : 0.9
                  }
                  strokeOpacity={
                    isHighlighted
                      ? selectedId
                        ? 0.8
                        : edge.score >= 82
                        ? 0.42
                        : 0.2
                      : 0.05
                  }
                />
              );
            })}

            {/* Garment Nodes */}
            {Array.from(nodeMap.values()).map(({ garment, x, y }) => {
              const isSelected = garment.id === selectedId;
              const isDimmed = selectedId !== null && !connectedIds.has(garment.id);
              const isWarn = garment.status === "consider_remove";
              const shortName =
                garment.name.length > 21
                  ? garment.name.slice(0, 20) + "…"
                  : garment.name;

              return (
                <g
                  key={garment.id}
                  transform={`translate(${x}, ${y})`}
                  onClick={() => onSelect(isSelected ? null : garment.id)}
                  className="cursor-pointer transition-opacity duration-200"
                  style={{ opacity: isDimmed ? 0.22 : 1 }}
                >
                  <rect
                    x={-92}
                    y={-21}
                    width={184}
                    height={42}
                    rx={3}
                    fill={isSelected ? "#141311" : "#FDFCFA"}
                    stroke={
                      isSelected
                        ? "#141311"
                        : isWarn
                        ? "#9E4B35"
                        : "#DDD7CD"
                    }
                    strokeWidth={isSelected ? 1.5 : 1}
                  />
                  <circle
                    cx={-72}
                    cy={0}
                    r={10}
                    fill={garment.colorHex}
                    stroke={isSelected ? "#F6F3EC" : "#D4CDC2"}
                    strokeWidth="1"
                  />
                  <text
                    x={-54}
                    y={-2}
                    className={`text-[11px] font-medium ${
                      isSelected ? "fill-[#F6F3EC]" : "fill-[#141311]"
                    }`}
                  >
                    {shortName}
                  </text>
                  <text
                    x={-54}
                    y={12}
                    className={`font-technical text-[9px] uppercase tracking-wider ${
                      isSelected ? "fill-[#CFC8BC]" : "fill-[#6B655D]"
                    }`}
                  >
                    {CATEGORY_LABELS[garment.category]} · {garment.size}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Right: Per-Garment Inspector + Outfits Where It Shines */}
      <div className="lg:col-span-4 bg-[#FDFCFA] border border-[#E3DDD3] rounded-sm p-5 flex flex-col justify-between">
        {selectedGarment ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 pb-4 border-b border-[#E3DDD3]">
              {selectedGarment.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedGarment.imageUrl}
                  alt={selectedGarment.name}
                  className="w-12 h-14 object-cover rounded-sm border border-[#E3DDD3] shrink-0"
                />
              ) : (
                <span
                  className="w-8 h-8 rounded-full border border-[#D4CDC2] shrink-0"
                  style={{ backgroundColor: selectedGarment.colorHex }}
                />
              )}
              <div className="min-w-0">
                <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D]">
                  {CATEGORY_LABELS[selectedGarment.category]} · {selectedGarment.size}
                </p>
                <h4 className="font-editorial text-xl font-medium leading-tight">
                  {selectedGarment.name}
                </h4>
              </div>
            </div>

            <div>
              <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6B655D] mb-2">
                Combinaciones completas donde brilla ({selectedOutfits.length})
              </p>

              {selectedOutfits.length === 0 ? (
                <p className="text-xs text-[#9E4B35] bg-[#9E4B35]/5 border border-[#9E4B35]/20 p-3 rounded-sm">
                  Sin combinaciones fuertes bajo tu estilo actual. Revisa si conviene
                  moverla a deporte/casa en Auditoría.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {selectedOutfits.map((outfit) => (
                    <div
                      key={outfit.id}
                      className="p-3 bg-[#F6F3EC] border border-[#E5DFD5] rounded-sm space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-technical text-[10px] uppercase text-[#6B655D]">
                          {outfit.occasion}
                        </span>
                        <span className="font-technical text-xs font-medium text-[#455240]">
                          {outfit.score}%
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {outfit.garmentIds.map((gid) => {
                          const item = garmentLookup.get(gid);
                          if (!item) return null;
                          return (
                            <div
                              key={gid}
                              className="flex-1 min-w-0"
                              title={item.name}
                            >
                              {item.imageUrl && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="w-full aspect-square object-cover rounded-sm border border-[#DDD7CD]"
                                />
                              )}
                              <p className="text-[10px] text-[#6B655D] truncate mt-1">
                                {item.primaryColor}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                      {onTryCombination && (
                        <button
                          type="button"
                          onClick={() => onTryCombination(outfit.garmentIds)}
                          className="w-full py-1.5 text-[11px] font-medium bg-[#FDFCFA] hover:bg-[#141311] hover:text-[#F6F3EC] border border-[#D8D1C5] rounded-sm transition-colors"
                        >
                          Probar esta combinación en Try-On →
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="my-auto py-10 text-center">
            <p className="font-editorial text-2xl text-[#141311] mb-2">
              Elige cualquier prenda
            </p>
            <p className="text-sm text-[#6B655D] leading-relaxed">
              Toca cualquier tarjeta del grafo (poleras, chinos o tus 7 pares de
              zapatos) para ver todas las combinaciones completas donde encaja.
            </p>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-[#E3DDD3] flex items-center justify-between font-technical text-[11px] text-[#6B655D]">
          <span>{activeGarments.length} prendas en grafo</span>
          <span>{connections.length} vínculos óptimos</span>
        </div>
      </div>
    </div>
  );
}
