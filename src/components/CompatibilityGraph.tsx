"use client";

import { useMemo } from "react";
import type { Garment, PairConnection } from "@/lib/schema";

interface CompatibilityGraphProps {
  garments: Garment[];
  connections: PairConnection[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

const CATEGORY_LABELS: Record<Garment["category"], string> = {
  top: "Top",
  bottom: "Pantalón",
  outerwear: "Capa",
  footwear: "Calzado",
  accessory: "Accesorio",
};

const GRAPH_WIDTH = 680;
const GRAPH_HEIGHT = 400;
const GRAPH_CX = GRAPH_WIDTH / 2;
const GRAPH_CY = GRAPH_HEIGHT / 2;
const GRAPH_RX = 240;
const GRAPH_RY = 140;

export function CompatibilityGraph({
  garments,
  connections,
  selectedId,
  onSelect,
}: CompatibilityGraphProps) {
  const activeGarments = useMemo(
    () =>
      garments.filter(
        (g) => g.status !== "archived" && g.subcategory !== "underwear"
      ),
    [garments]
  );

  const width = GRAPH_WIDTH;
  const height = GRAPH_HEIGHT;
  const cx = GRAPH_CX;
  const cy = GRAPH_CY;
  const rx = GRAPH_RX;
  const ry = GRAPH_RY;

  const nodes = useMemo(() => {
    const n = activeGarments.length;
    return activeGarments.map((g, idx) => {
      const angle = (idx / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
      return {
        garment: g,
        x: GRAPH_CX + Math.cos(angle) * GRAPH_RX,
        y: GRAPH_CY + Math.sin(angle) * GRAPH_RY,
      };
    });
  }, [activeGarments]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, (typeof nodes)[number]>();
    for (const node of nodes) {
      map.set(node.garment.id, node);
    }
    return map;
  }, [nodes]);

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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-4 sm:p-6">
        <div className="flex items-baseline justify-between mb-4">
          <div>
            <p className="font-technical text-[11px] uppercase tracking-[0.18em] text-[#6D675F]">
              Red de Sinergia
            </p>
            <h3 className="font-editorial text-2xl font-medium text-[#181614]">
              Grafo de Conexiones del Armario
            </h3>
          </div>
          {selectedId && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="font-technical text-xs underline underline-offset-4 text-[#6D675F] hover:text-[#181614]"
            >
              Ver todas
            </button>
          )}
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Grafo interactivo de compatibilidad entre prendas"
          >
            {/* Subtle orbital guide */}
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              fill="none"
              stroke="#EAE4DA"
              strokeDasharray="3 5"
              strokeWidth="1"
            />

            {/* Edges */}
            {connections.map((edge) => {
              const a = nodeMap.get(edge.sourceId);
              const b = nodeMap.get(edge.targetId);
              if (!a || !b) return null;

              const isHighlighted =
                !selectedId ||
                edge.sourceId === selectedId ||
                edge.targetId === selectedId;

              return (
                <line
                  key={`${edge.sourceId}-${edge.targetId}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={edge.score >= 82 ? "#181614" : "#9E968A"}
                  strokeWidth={edge.score >= 82 ? 1.8 : 1.1}
                  strokeOpacity={isHighlighted ? (edge.score >= 82 ? 0.65 : 0.38) : 0.08}
                />
              );
            })}

            {/* Nodes */}
            {nodes.map(({ garment, x, y }) => {
              const isSelected = garment.id === selectedId;
              const isDimmed = selectedId !== null && !connectedIds.has(garment.id);
              const isWarn = garment.status === "consider_remove";

              return (
                <g
                  key={garment.id}
                  transform={`translate(${x}, ${y})`}
                  onClick={() => onSelect(isSelected ? null : garment.id)}
                  className="cursor-pointer transition-opacity duration-200"
                  style={{ opacity: isDimmed ? 0.25 : 1 }}
                >
                  {isSelected && (
                    <circle
                      r="27"
                      fill="none"
                      stroke="#181614"
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                  )}
                  <circle
                    r="21"
                    fill="#FCFBF8"
                    stroke={isWarn ? "#9E4B35" : isSelected ? "#181614" : "#CFC8BC"}
                    strokeWidth={isSelected ? 2 : 1.2}
                  />
                  <circle
                    r="13"
                    fill={garment.colorHex}
                    stroke="#E1DBD1"
                    strokeWidth="1"
                  />
                  <text
                    y="36"
                    textAnchor="middle"
                    className="fill-[#181614] text-[11px] font-medium"
                  >
                    {garment.name.length > 20
                      ? garment.name.slice(0, 19) + "…"
                      : garment.name}
                  </text>
                  <text
                    y="49"
                    textAnchor="middle"
                    className="fill-[#6D675F] font-technical text-[9px] uppercase tracking-wider"
                  >
                    {CATEGORY_LABELS[garment.category]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Side Inspector */}
      <div className="lg:col-span-4 bg-[#FCFBF8] border border-[#E1DBD1] rounded-sm p-5 flex flex-col justify-between">
        {selectedGarment ? (
          <div>
            <div className="flex items-center gap-3 pb-4 border-b border-[#E1DBD1]">
              <span
                className="w-7 h-7 rounded-full border border-[#D4CDC2] shrink-0"
                style={{ backgroundColor: selectedGarment.colorHex }}
              />
              <div>
                <p className="font-technical text-[10px] uppercase tracking-[0.16em] text-[#6D675F]">
                  {CATEGORY_LABELS[selectedGarment.category]} · {selectedGarment.size}
                </p>
                <h4 className="font-editorial text-xl font-medium leading-tight">
                  {selectedGarment.name}
                </h4>
              </div>
            </div>

            <p className="mt-4 mb-2 font-technical text-[11px] uppercase tracking-[0.16em] text-[#6D675F]">
              Conexiones directas ({selectedLinks.length})
            </p>

            {selectedLinks.length === 0 ? (
              <p className="text-sm text-[#9E4B35] bg-[#9E4B35]/5 border border-[#9E4B35]/20 p-3 rounded-sm">
                Sin conexiones fuertes en tu estilo actual. Candidata a revisar en Auditoría.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {selectedLinks.map((link) => {
                  const otherId =
                    link.sourceId === selectedGarment.id
                      ? link.targetId
                      : link.sourceId;
                  const other = nodeMap.get(otherId)?.garment;
                  if (!other) return null;

                  return (
                    <li
                      key={otherId}
                      onClick={() => onSelect(otherId)}
                      className="p-2.5 bg-[#F7F4EE] hover:bg-[#EFECE5] border border-[#E6E0D6] rounded-sm cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-[#CFC8BC] shrink-0"
                            style={{ backgroundColor: other.colorHex }}
                          />
                          <span className="text-sm font-medium truncate">
                            {other.name}
                          </span>
                        </div>
                        <span className="font-technical text-xs font-medium text-[#181614] shrink-0">
                          {link.score}%
                        </span>
                      </div>
                      <p className="text-xs text-[#6D675F] mt-1">
                        {link.reasons[0]}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <div className="my-auto py-8 text-center">
            <p className="font-editorial text-2xl text-[#181614] mb-2">
              Explora cada prenda
            </p>
            <p className="text-sm text-[#6D675F] leading-relaxed">
              Toca cualquier nodo en el grafo para ver con qué piezas de tu armario
              conecta mejor y detectar prendas aisladas.
            </p>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-[#E1DBD1] flex items-center justify-between font-technical text-[11px] text-[#6D675F]">
          <span>{activeGarments.length} prendas activas</span>
          <span>{connections.length} vínculos válidos</span>
        </div>
      </div>
    </div>
  );
}
