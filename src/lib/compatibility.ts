import type {
  BodyProfile,
  CritiqueResult,
  Garment,
  OutfitCombination,
  PairConnection,
  ShoppingCandidateInput,
  StyleProfile,
} from "./schema";

const COMPLEMENTARY_PAIRS = new Set([
  "top:bottom",
  "bottom:top",
  "top:outerwear",
  "outerwear:top",
  "top:footwear",
  "footwear:top",
  "bottom:outerwear",
  "outerwear:bottom",
  "bottom:footwear",
  "footwear:bottom",
  "outerwear:footwear",
  "footwear:outerwear",
  "accessory:top",
  "top:accessory",
  "accessory:bottom",
  "bottom:accessory",
  "accessory:outerwear",
  "outerwear:accessory",
  "accessory:footwear",
  "footwear:accessory",
]);

function canPair(a: Garment, b: Garment): boolean {
  if (a.id === b.id) return false;
  if (COMPLEMENTARY_PAIRS.has(`${a.category}:${b.category}`)) return true;
  // Allow layering t-shirt + shirt
  if (
    a.category === "top" &&
    b.category === "top" &&
    ((a.subcategory === "t-shirt" && b.subcategory === "shirt") ||
      (a.subcategory === "shirt" && b.subcategory === "t-shirt"))
  ) {
    return true;
  }
  return false;
}

function colorHarmonyScore(
  a: Garment,
  b: Garment,
  colorRestraint: number
): { score: number; reason: string } {
  const fA = a.colorFamily;
  const fB = b.colorFamily;

  if (
    (fA === "neutral" || fA === "dark_neutral") &&
    (fB === "neutral" || fB === "dark_neutral")
  ) {
    return { score: 28, reason: "Armonía neutra de alta versatilidad" };
  }

  if (
    (fA === "neutral" || fA === "dark_neutral") &&
    (fB === "earth" || fB === "cool" || fB === "warm")
  ) {
    return { score: 25, reason: "Base neutra equilibrando tono de acento" };
  }

  if (
    (fB === "neutral" || fB === "dark_neutral") &&
    (fA === "earth" || fA === "cool" || fA === "warm")
  ) {
    return { score: 25, reason: "Base neutra equilibrando tono de acento" };
  }

  if (fA === "earth" && fB === "earth") {
    return { score: 22, reason: "Paleta tonal orgánica coherente" };
  }

  if (fA === "bright" || fB === "bright") {
    const penalty = colorRestraint > 70 ? 6 : 14;
    return {
      score: penalty,
      reason: "Contraste cromático alto frente al perfil minimalista",
    };
  }

  return { score: 17, reason: "Combinación cromática aceptable" };
}

export function scoreGarmentPair(
  a: Garment,
  b: Garment,
  style: StyleProfile
): PairConnection | null {
  if (!canPair(a, b)) return null;

  const sharedSeasons = a.seasons.filter((s) => b.seasons.includes(s));
  if (sharedSeasons.length === 0) return null;

  let score = 20;
  const reasons: string[] = [];

  // 1. Color harmony (up to 28 pts)
  const color = colorHarmonyScore(a, b, style.sliders.colorRestraint);
  score += color.score;
  reasons.push(color.reason);

  // 2. Formality alignment (up to 22 pts)
  const formDiff = Math.abs(a.formality - b.formality);
  if (formDiff <= 1) {
    score += 22;
    reasons.push("Nivel de formalidad coherente");
  } else if (formDiff === 2) {
    score += 13;
    reasons.push("Contraste smart-casual manejable");
  } else {
    score += 4;
  }

  // 3. Pattern restraint (up to 15 pts)
  if (a.pattern === "solid" && b.pattern === "solid") {
    score += 15;
  } else if (
    (a.pattern === "solid" || a.pattern === "textured") &&
    (b.pattern === "solid" || b.pattern === "textured")
  ) {
    score += 14;
    reasons.push("Juego sutil de texturas limpias");
  } else if (a.pattern === "graphic" || b.pattern === "graphic") {
    score += style.sliders.minimalism > 70 ? 2 : 9;
  } else {
    score += 9;
  }

  // 4. Active style alignment (up to 15 pts)
  const aAligned = a.styleTags.includes(style.activePresetId);
  const bAligned = b.styleTags.includes(style.activePresetId);
  if (aAligned && bAligned) {
    score += 15;
    reasons.push("Alineado al estilo objetivo activo");
  } else if (aAligned || bAligned) {
    score += 8;
  }

  return {
    sourceId: a.id,
    targetId: b.id,
    score: Math.min(100, Math.max(0, Math.round(score))),
    reasons: reasons.slice(0, 3),
  };
}

export function buildCompatibilityGraph(
  garments: Garment[],
  style: StyleProfile
): PairConnection[] {
  const active = garments.filter(
    (g) => g.status !== "archived" && g.subcategory !== "underwear"
  );
  const connections: PairConnection[] = [];

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const pair = scoreGarmentPair(active[i], active[j], style);
      if (pair && pair.score >= 58) {
        connections.push(pair);
      }
    }
  }

  return connections.sort((a, b) => b.score - a.score);
}

export function generateOutfits(
  garments: Garment[],
  style: StyleProfile
): OutfitCombination[] {
  const active = garments.filter(
    (g) => g.status === "active" && g.subcategory !== "underwear"
  );
  const tops = active.filter((g) => g.category === "top");
  const bottoms = active.filter((g) => g.category === "bottom");
  const footwear = active.filter((g) => g.category === "footwear");
  const outerwear = active.filter((g) => g.category === "outerwear");

  const preset = style.activePresetId;
  const activeSeason = style.activeSeason;
  const targetFormality = 1 + (style.sliders.formality / 100) * 4; // 1..5 scale
  const wantsLayering =
    preset === "functional-layering" ||
    preset === "urban-contemporary" ||
    activeSeason === "autumn" ||
    activeSeason === "winter";

  const outfits: OutfitCombination[] = [];

  for (const top of tops) {
    for (const bottom of bottoms) {
      const tb = scoreGarmentPair(top, bottom, style);
      if (!tb || tb.score < 58) continue;

      // Score all compatible shoes and keep top 1-2 depending on style variety
      const rankedShoes = footwear
        .map((shoe) => {
          const sb = scoreGarmentPair(shoe, bottom, style);
          const st = scoreGarmentPair(shoe, top, style);
          if (!sb || !st) return { shoe, avg: 0 };
          let avg = (sb.score + st.score) / 2;
          // Style-preset footwear affinity
          if (preset === "modern-tailoring" && shoe.formality >= 4) avg += 9;
          if (preset === "urban-contemporary" && shoe.subcategory === "sneakers") avg += 8;
          if (preset === "smart-casual-minimal" && (shoe.subcategory === "boots" || shoe.subcategory === "loafers")) avg += 5;
          return { shoe, avg };
        })
        .filter((x) => x.avg >= 58)
        .sort((x, y) => y.avg - x.avg);

      const bestShoe = rankedShoes[0];
      if (!bestShoe) continue;

      const baseIds = [top.id, bottom.id, bestShoe.shoe.id];
      const avgFormality = (top.formality + bottom.formality + bestShoe.shoe.formality) / 3;

      // Style & season calibration bonus
      let styleAdj = 0;
      const formGap = Math.abs(avgFormality - targetFormality);
      styleAdj += Math.round((1.5 - formGap) * 4);

      if (activeSeason !== "all") {
        const allMatchSeason = [top, bottom, bestShoe.shoe].every((g) =>
          g.seasons.includes(activeSeason)
        );
        styleAdj += allMatchSeason ? 7 : -12;
      }

      if (preset === "modern-tailoring") {
        if (top.subcategory === "shirt" || top.subcategory === "polo") styleAdj += 7;
        if (bottom.formality >= 3 && bestShoe.shoe.formality >= 4) styleAdj += 5;
      } else if (preset === "urban-contemporary") {
        if (top.pattern === "striped" || top.colorFamily === "warm" || bottom.subcategory === "linen-trousers") {
          styleAdj += 6;
        }
      } else if (preset === "smart-casual-minimal") {
        if (top.pattern === "solid" || top.pattern === "textured") styleAdj += 5;
      }

      const baseScore = Math.min(
        99,
        Math.max(50, Math.round((tb.score + bestShoe.avg) / 2 + styleAdj))
      );

      const isEvening =
        (bottom.colorFamily === "dark_neutral" || top.colorFamily === "dark_neutral") &&
        avgFormality >= 3.0;
      const isSummerLinen =
        bottom.subcategory === "linen-trousers" || bestShoe.shoe.subcategory === "loafers";

      const occasion =
        avgFormality >= 3.5
          ? "Oficina / Tailoring"
          : isEvening
          ? "Cena / Noche Smart-Casual"
          : isSummerLinen
          ? "Terraza / Verano Limpio"
          : avgFormality >= 2.5
          ? "Smart-Casual Diario"
          : "Fin de Semana Urbano";

      const styleTitlePrefix =
        avgFormality >= 3.5
          ? "Look Pulido"
          : isEvening
          ? "Noche Sobria"
          : isSummerLinen
          ? "Verano Editorial"
          : "Cápsula Minimal";

      outfits.push({
        id: `outfit-${baseIds.join("-")}`,
        title: `${styleTitlePrefix} · ${top.primaryColor} & ${bottom.primaryColor}`,
        garmentIds: baseIds,
        score: baseScore,
        occasion,
        rationale: `${tb.reasons[0] ?? "Armonía equilibrada"} · ${bestShoe.shoe.name} cierra la proporción para 1.88 m.`,
      });

      // Proactive Capa 1 + Capa 2 layered proposals (hoodie/mid-layer over Capa 1)
      for (const layer of outerwear) {
        const lt = scoreGarmentPair(layer, top, style);
        const lb = scoreGarmentPair(layer, bottom, style);
        if (!lt || !lb) continue;

        // Avoid layering casual fleece hoodie over formal button-down in Modern Tailoring
        if (preset === "modern-tailoring" && layer.subcategory === "hoodie") continue;
        // Prefer layering hoodie over tees / polos / clean casual bases
        if (layer.subcategory === "hoodie" && top.subcategory === "shirt") continue;

        let layerScore = Math.round((baseScore + lt.score + lb.score) / 3);
        if (wantsLayering) layerScore += 10;
        if (activeSeason === "autumn" || activeSeason === "winter") layerScore += 6;
        if (bestShoe.shoe.subcategory === "sneakers" || bestShoe.shoe.subcategory === "boots") {
          layerScore += 4;
        }
        layerScore = Math.min(98, Math.max(55, layerScore));

        if (layerScore >= 64) {
          const layerIds = [top.id, layer.id, bottom.id, bestShoe.shoe.id];
          outfits.push({
            id: `outfit-${layerIds.join("-")}`,
            title: `Capas 1+2 · ${layer.primaryColor} sobre ${top.primaryColor}`,
            garmentIds: layerIds,
            score: layerScore,
            occasion:
              layer.formality >= 3
                ? "Smart-Casual con Capas"
                : "Capas Urbanas / Viaje",
            rationale: `${layer.name} abierto sobre ${top.name} crea verticalidad y relieve para 1.88 m.`,
          });
        }
      }
    }
  }

  // Diversified selection: avoid repeating the same top/bottom too many times at the top
  const sorted = outfits.sort((a, b) => b.score - a.score);
  const picked: OutfitCombination[] = [];
  const topCounts = new Map<string, number>();
  const bottomCounts = new Map<string, number>();
  const seen = new Set<string>();

  for (const o of sorted) {
    if (seen.has(o.id)) continue;
    const tId = o.garmentIds[0];
    const bId = o.garmentIds.find((id) => bottoms.some((b) => b.id === id)) ?? "";
    const tc = topCounts.get(tId) ?? 0;
    const bc = bottomCounts.get(bId) ?? 0;
    if (tc >= 3 || bc >= 4) continue;
    picked.push(o);
    seen.add(o.id);
    topCounts.set(tId, tc + 1);
    if (bId) bottomCounts.set(bId, bc + 1);
    if (picked.length >= 24) break;
  }

  return picked;
}

export function getOutfitsForGarment(
  garmentId: string,
  garments: Garment[],
  style: StyleProfile
): OutfitCombination[] {
  const target = garments.find((g) => g.id === garmentId);
  if (!target || target.subcategory === "underwear") return [];

  // Temporarily treat the inspected garment as active so user can also explore combinations for any item
  const pool = garments.map((g) =>
    g.id === garmentId ? { ...g, status: "active" as const } : g
  );
  const all = generateOutfits(pool, style);
  return all.filter((o) => o.garmentIds.includes(garmentId)).slice(0, 6);
}

export interface CustomComboEvaluation {
  score: number;
  verdict: "Excelente" | "Coherente" | "Forzado";
  reasons: string[];
  warnings: string[];
}

export function scoreCustomCombination(
  selected: Garment[],
  style: StyleProfile
): CustomComboEvaluation {
  if (selected.length < 2) {
    return {
      score: 100,
      verdict: "Excelente",
      reasons: ["Selecciona al menos 2 prendas para evaluar la sinergia completa."],
      warnings: [],
    };
  }

  let total = 0;
  let pairs = 0;
  const reasons = new Set<string>();
  const warnings: string[] = [];

  for (let i = 0; i < selected.length; i++) {
    for (let j = i + 1; j < selected.length; j++) {
      const pair = scoreGarmentPair(selected[i], selected[j], style);
      if (pair) {
        total += pair.score;
        pairs++;
        if (pair.reasons[0]) reasons.add(pair.reasons[0]);
      } else {
        warnings.push(
          `${selected[i].name} y ${selected[j].name} no comparten temporada o categoría complementaria.`
        );
      }
    }
  }

  for (const g of selected) {
    if (g.pattern === "graphic" && style.sliders.minimalism >= 75) {
      warnings.push(`"${g.name}" tiene gráfico/logo visible que rompe el minimalismo.`);
    }
    if (g.condition === "worn") {
      warnings.push(`"${g.name}" muestra desgaste visible; conviene restaurar antes de usar.`);
    }
  }

  const score = pairs > 0 ? Math.round(total / pairs) : 50;
  const verdict = score >= 80 ? "Excelente" : score >= 65 ? "Coherente" : "Forzado";

  return {
    score,
    verdict,
    reasons: Array.from(reasons).slice(0, 3),
    warnings: warnings.slice(0, 3),
  };
}

export interface AuditReport {
  capsuleHealthScore: number;
  eliminateCandidates: {
    garment: Garment;
    reason: string;
    severity: "high" | "medium";
  }[];
  gapRecommendations: {
    title: string;
    category: Garment["category"];
    impact: string;
    timing: "ahora" | "esperar_85kg";
    rationale: string;
  }[];
}

export function buildWardrobeAudit(
  garments: Garment[],
  style: StyleProfile,
  body: BodyProfile
): AuditReport {
  const graph = buildCompatibilityGraph(garments, style);
  const connectionCount = new Map<string, number>();

  for (const edge of graph) {
    connectionCount.set(edge.sourceId, (connectionCount.get(edge.sourceId) ?? 0) + 1);
    connectionCount.set(edge.targetId, (connectionCount.get(edge.targetId) ?? 0) + 1);
  }

  const eliminateCandidates: AuditReport["eliminateCandidates"] = [];

  for (const g of garments) {
    if (g.subcategory === "underwear") continue;
    const links = connectionCount.get(g.id) ?? 0;
    const isStyleAligned = g.styleTags.includes(style.activePresetId);
    const reasons: string[] = [];

    if (g.status === "consider_remove") {
      reasons.push("Marcada para depuración");
    }
    if (g.condition === "worn") {
      reasons.push("Desgaste visible que resta pulcritud al conjunto");
    }
    if (!isStyleAligned) {
      reasons.push(`Fuera del estilo activo (${style.activePresetId})`);
    }
    if (g.pattern === "graphic" && style.sliders.minimalism >= 75) {
      reasons.push("Estampado gráfico compite con tu umbral de minimalismo");
    }
    if (links <= 1 && garments.length >= 4) {
      reasons.push(`Prenda aislada (solo ${links} conexión fuerte en tu closet)`);
    }

    if (reasons.length > 0) {
      eliminateCandidates.push({
        garment: g,
        reason: reasons.join(". ") + ".",
        severity: reasons.length >= 2 || g.status === "consider_remove" ? "high" : "medium",
      });
    }
  }

  const hasSub = (sub: string) =>
    garments.some(
      (g) =>
        g.status === "active" &&
        g.subcategory.toLowerCase().includes(sub.toLowerCase())
    );

  const isLosingWeight =
    body.weightTrend === "losing_rapidly" &&
    body.currentWeightKg - body.targetWeightKg >= 5;

  const gapRecommendations: AuditReport["gapRecommendations"] = [];

  if (!hasSub("loafer") && !hasSub("derby") && !hasSub("boot")) {
    gapRecommendations.push({
      title: "Botín Chelsea o Derby minimalista en gamuza espresso/negro (46 EU)",
      category: "footwear",
      impact: "Eleva instantáneamente todos tus looks smart-casual y oficina",
      timing: "ahora",
      rationale:
        "Tu talla de calzado (46 EU / 12 US) no cambia al bajar de 97 kg a 85 kg: es la inversión más segura hoy.",
    });
  }

  if (!hasSub("knit") && !hasSub("sweater") && !hasSub("cardigan")) {
    gapRecommendations.push({
      title: "Sweater Merino cuello redondo o polo de punto en piedra/marino (Talla L Tall)",
      category: "top",
      impact: "Desbloquea +4 combinaciones otoñales/invernales sobre camisa o solo",
      timing: "ahora",
      rationale:
        "El punto fino se adapta bien a la transición de peso y estiliza el torso alto (1.88 m).",
    });
  }

  if (!hasSub("blazer") && !hasSub("coat")) {
    gapRecommendations.push({
      title: "Abrigo recto de lana o blazer desestructurado en azul marino/camel",
      category: "outerwear",
      impact: "Ancla tu armario cápsula para eventos smart-casual y clima frío",
      timing: isLosingWeight ? "esperar_85kg" : "ahora",
      rationale: isLosingWeight
        ? "Conviene esperar a acercarte a los 85 kg para que el calce de hombros y cintura sea definitivo."
        : "Pieza angular de alta durabilidad y combinabilidad.",
    });
  }

  if (!hasSub("denim") && !hasSub("trouser")) {
    gapRecommendations.push({
      title: "Pantalón de pinzas fluido o denim índigo oscuro sin lavados",
      category: "bottom",
      impact: "Duplica las rotaciones base con todas tus camisas y poleras",
      timing: isLosingWeight ? "esperar_85kg" : "ahora",
      rationale: isLosingWeight
        ? "Actualmente en US 36 / F46; al bajar hacia 85 kg bajarás 2–3 tallas de cintura. Evita comprar pantalones costosos hasta estabilizar."
        : "Cubre el rango entre casual y smart-casual.",
    });
  }

  const activeCount = garments.filter((g) => g.status === "active").length;
  const alignedCount = garments.filter(
    (g) => g.status === "active" && g.styleTags.includes(style.activePresetId)
  ).length;
  const alignmentRatio = activeCount > 0 ? alignedCount / activeCount : 0;
  const penalty = eliminateCandidates.filter((e) => e.severity === "high").length * 10;
  const capsuleHealthScore = Math.max(
    35,
    Math.min(98, Math.round(alignmentRatio * 88 + 10 - penalty))
  );

  return {
    capsuleHealthScore,
    eliminateCandidates,
    gapRecommendations,
  };
}

export function evaluateCandidateLocally(
  candidate: ShoppingCandidateInput,
  wardrobe: Garment[],
  style: StyleProfile,
  body: BodyProfile
): CritiqueResult {
  const tempGarment: Garment = {
    id: "candidate-preview",
    name: candidate.name,
    category: candidate.category,
    subcategory: candidate.subcategory,
    primaryColor: candidate.primaryColor,
    colorHex: candidate.colorHex,
    colorFamily: candidate.colorFamily,
    pattern: candidate.pattern,
    fabric: candidate.fabric,
    fit: candidate.fit,
    size:
      candidate.category === "footwear"
        ? `${body.sizes.shoesEu} EU`
        : candidate.category === "bottom"
        ? `US ${body.sizes.pantsUs}`
        : body.sizes.tops,
    formality: candidate.formality,
    seasons: candidate.seasons,
    condition: "excellent",
    status: "active",
    weightSensitive: candidate.category === "bottom",
    batch: "shopping-candidate",
    styleTags: [style.activePresetId],
    notes: candidate.notes ?? "",
  };

  const activeWardrobe = wardrobe.filter((g) => g.status === "active");
  const compatibleGarments = activeWardrobe
    .map((g) => {
      const pair = scoreGarmentPair(tempGarment, g, style);
      return pair ? { garment: g, score: pair.score, reasons: pair.reasons } : null;
    })
    .filter((x): x is { garment: Garment; score: number; reasons: string[] } => Boolean(x))
    .sort((a, b) => b.score - a.score);

  const strongMatches = compatibleGarments.filter((m) => m.score >= 70);
  const duplicates = activeWardrobe.filter(
    (g) =>
      g.category === candidate.category &&
      g.subcategory.toLowerCase() === candidate.subcategory.toLowerCase() &&
      g.colorFamily === candidate.colorFamily
  );

  const avgTopScore =
    strongMatches.length > 0
      ? strongMatches.slice(0, 4).reduce((acc, m) => acc + m.score, 0) /
        Math.min(4, strongMatches.length)
      : compatibleGarments[0]?.score ?? 45;

  let synergyScore = Math.round(avgTopScore);
  const pros: string[] = [];
  const cons: string[] = [];

  if (strongMatches.length >= 3) {
    pros.push(
      `Alta sinergia: combina de inmediato con ${strongMatches.length} prendas activas de tu closet.`
    );
  } else if (strongMatches.length >= 1) {
    pros.push(`Conecta bien con ${strongMatches.length} prenda(s) clave de tu armario.`);
  } else {
    cons.push("Pocas conexiones fuertes con tu inventario actual: riesgo de prenda huérfana.");
    synergyScore -= 18;
  }

  if (candidate.colorFamily === "neutral" || candidate.colorFamily === "dark_neutral") {
    pros.push(`Color ${candidate.primaryColor} integrado con tu paleta minimalista base.`);
  } else if (candidate.colorFamily === "bright" && style.sliders.colorRestraint >= 70) {
    cons.push("Color demasiado saturado para tu calibración actual de sobriedad cromática.");
    synergyScore -= 16;
  }

  if (candidate.pattern === "graphic" && style.sliders.minimalism >= 75) {
    cons.push("El estampado gráfico reduce combinabilidad dentro de tu perfil Smart-casual.");
    synergyScore -= 14;
  }

  if (duplicates.length > 0) {
    cons.push(
      `Posible duplicidad con "${duplicates[0].name}" (misma subcategoría y familia de color).`
    );
    synergyScore -= 12;
  }

  const isLosingWeight =
    body.weightTrend === "losing_rapidly" &&
    body.currentWeightKg - body.targetWeightKg >= 5;

  let weightTransitionAdvice =
    "Compra segura respecto a tu evolución de peso.";
  if (isLosingWeight && candidate.category === "bottom") {
    weightTransitionAdvice = `Alerta de transición (${body.currentWeightKg} kg → ${body.targetWeightKg} kg): los pantalones talla US ${body.sizes.pantsUs} quedarán grandes pronto. Solo comprar si es económico o imprescindible hoy.`;
    cons.push("Prenda sensible a la bajada de peso en curso (97 → 85 kg).");
    synergyScore -= 12;
  } else if (isLosingWeight && candidate.category === "footwear") {
    weightTransitionAdvice = `Excelente momento para invertir: tu talla ${body.sizes.shoesEu} EU (${body.sizes.shoesUs} US) se mantiene estable durante la transición a ${body.targetWeightKg} kg.`;
    pros.push("Inversión inmune a tu cambio de peso.");
  }

  const bodyFitAdvice =
    candidate.category === "top"
      ? `Para tu estatura (${body.heightCm} cm), verifica que el largo de cuerpo en talla ${body.sizes.tops} sea ≥ 73 cm para evitar que quede corta sin pasar a XL ancha.`
      : candidate.category === "bottom"
      ? `Con ${body.heightCm} cm, prioriza tiro medio-alto y largo de pierna 32–34 para mantener proporción limpia.`
      : `Verificar proporción limpia en hombros/largo acorde a tus ${body.heightCm} cm.`;

  synergyScore = Math.max(15, Math.min(98, synergyScore));

  const verdict: CritiqueResult["verdict"] =
    synergyScore >= 76 && cons.length <= 1
      ? "comprar"
      : synergyScore >= 56
      ? "evaluar"
      : "descartar";

  const headline =
    verdict === "comprar"
      ? "Hace sentido estratégico en tu closet"
      : verdict === "evaluar"
      ? "Viable con matices — revisa ajuste y prioridad"
      : "No hace sentido ahora — baja sinergia o fuera de momento";

  // Build up to 3 concrete suggested outfits incorporating this candidate
  const suggestedOutfits: CritiqueResult["suggestedOutfits"] = [];
  const topPairs = strongMatches.slice(0, 3);
  for (const match of topPairs) {
    const third = activeWardrobe.find(
      (g) =>
        g.id !== match.garment.id &&
        g.category !== candidate.category &&
        g.category !== match.garment.category
    );
    const items = third ? [match.garment, third] : [match.garment];
    suggestedOutfits.push({
      title: `${candidate.name} + ${match.garment.name}`,
      garments: items,
      score: match.score,
    });
  }

  return {
    verdict,
    synergyScore,
    headline,
    pros,
    cons,
    bodyFitAdvice,
    weightTransitionAdvice,
    compatibleGarments: compatibleGarments.slice(0, 6),
    suggestedOutfits,
    poweredBy: "local-graph-engine",
  };
}
