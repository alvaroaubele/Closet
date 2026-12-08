#!/usr/bin/env npx tsx
/**
 * End-to-end automated verification suite for Closet Atelier.
 * Validates schemas, compatibility graph invariants, image assets, and live API routes.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  buildCompatibilityGraph,
  buildWardrobeAudit,
  evaluateCandidateLocally,
  generateOutfits,
} from "../src/lib/compatibility";
import {
  getBodyProfile,
  getDollLayers,
  getStyleProfile,
  getTryOnLooks,
  getWardrobe,
} from "../src/lib/storage";

const BASE_URL = process.env.CLOSET_URL || "http://localhost:3000";

async function main() {
  console.log("1. Validando esquemas Zod e invariantes del motor…");
  const [wardrobe, style, body, tryOnLooks, dollLayers] = await Promise.all([
    getWardrobe(),
    getStyleProfile(),
    getBodyProfile(),
    getTryOnLooks(),
    getDollLayers(),
  ]);

  assert.ok(wardrobe.garments.length >= 38, "Se esperaban >= 38 prendas (Tandas 1–3)");
  assert.equal(wardrobe.meta.isSampleData, false, "isSampleData debe ser false");
  assert.equal(body.heightCm, 188, "Estatura calibrada debe ser 188 cm");
  assert.ok(tryOnLooks.length >= 15, "Se esperaban >= 15 looks Try-On renderizados");
  assert.ok(Object.keys(dollLayers.top).length >= 20, "Se esperaban >= 20 capas Capa 1");
  assert.ok(Object.keys(dollLayers.mid).length >= 1, "Se esperaba >= 1 capa Capa 2");
  assert.ok(Object.keys(dollLayers.bottom).length >= 7, "Se esperaban >= 7 capas Pantalón");
  assert.ok(Object.keys(dollLayers.shoe).length >= 7, "Se esperaban >= 7 capas Calzado");

  const graph = buildCompatibilityGraph(wardrobe.garments, style);
  const outfits = generateOutfits(wardrobe.garments, style);
  const audit = buildWardrobeAudit(wardrobe.garments, style, body);

  assert.ok(graph.length > 0, "El grafo debe contener vínculos válidos");
  assert.ok(outfits.length >= 4, "Debe generar al menos 4 outfits reales");
  assert.ok(
    audit.eliminateCandidates.length >= 3,
    "Auditoría debe detectar prendas promocionales/deportivas"
  );

  // Invariant: underwear must never enter outfit graph or lookbook
  const underwearIds = new Set(
    wardrobe.garments.filter((g) => g.subcategory === "underwear").map((g) => g.id)
  );
  for (const edge of graph) {
    assert.notEqual(edge.sourceId, edge.targetId, "No debe haber auto-bucles");
    assert.ok(!underwearIds.has(edge.sourceId) && !underwearIds.has(edge.targetId), "Ropa interior excluida del grafo");
    assert.ok(edge.score >= 0 && edge.score <= 100, "Puntaje fuera de rango 0-100");
  }
  for (const look of tryOnLooks) {
    const filePath = path.join(process.cwd(), "public", look.imagePath.replace(/^\//, ""));
    await fs.access(filePath);
  }
  const allLayerUrls = [
    ...Object.values(dollLayers.top),
    ...Object.values(dollLayers.mid),
    ...Object.values(dollLayers.outer),
    ...Object.values(dollLayers.bottom),
    ...Object.values(dollLayers.shoe),
  ];
  for (const url of allLayerUrls) {
    const cleanPath = url.split("?")[0].replace(/^\//, "");
    await fs.access(path.join(process.cwd(), "public", cleanPath));
  }
  console.log(`   ✓ ${wardrobe.garments.length} prendas · ${graph.length} vínculos · ${outfits.length} outfits · ${tryOnLooks.length} renders · ${allLayerUrls.length} capas O(N) OK`);

  console.log("2. Validando lógica de Crítica Pre-Compra (3 escenarios)…");
  const boot = evaluateCandidateLocally(
    {
      name: "Botín Chelsea Gamuza Espresso",
      category: "footwear",
      subcategory: "boots",
      primaryColor: "Espresso",
      colorHex: "#3B2B23",
      colorFamily: "earth",
      pattern: "textured",
      fabric: "Gamuza",
      fit: "regular",
      formality: 4,
      seasons: ["autumn", "winter", "spring"],
    },
    wardrobe.garments,
    style,
    body
  );
  assert.equal(boot.verdict, "comprar", `Esperado 'comprar' para botín 46 EU, obtenido '${boot.verdict}'`);

  const bomber = evaluateCandidateLocally(
    {
      name: "Chaqueta Bomber Logo Rojo",
      category: "outerwear",
      subcategory: "bomber",
      primaryColor: "Rojo Vivo",
      colorHex: "#B83227",
      colorFamily: "bright",
      pattern: "graphic",
      fabric: "Nylon",
      fit: "oversized",
      formality: 1,
      seasons: ["autumn", "winter"],
    },
    wardrobe.garments,
    style,
    body
  );
  assert.equal(bomber.verdict, "descartar", `Esperado 'descartar' para bomber gráfica, obtenido '${bomber.verdict}'`);
  console.log(`   ✓ Botín Chelsea -> ${boot.verdict} (${boot.synergyScore}/100) · Bomber Roja -> ${bomber.verdict} (${bomber.synergyScore}/100)`);

  console.log(`3. Validando servidor en vivo (${BASE_URL})…`);
  const homeRes = await fetch(`${BASE_URL}/`);
  assert.equal(homeRes.status, 200, "GET / debe devolver 200");

  const stateRes = await fetch(`${BASE_URL}/api/state`);
  assert.equal(stateRes.status, 200, "GET /api/state debe devolver 200");
  const stateJson = (await stateRes.json()) as {
    wardrobe: { garments: { imageUrl?: string }[] };
    tryOnLooks: { imagePath: string }[];
    dollLayers: {
      top: Record<string, string>;
      mid: Record<string, string>;
      outer: Record<string, string>;
      bottom: Record<string, string>;
      shoe: Record<string, string>;
    };
  };

  // Verify every catalog, try-on, and O(N) doll layer image returns HTTP 200
  const assetPaths = [
    ...(stateJson.wardrobe.garments.map((g) => g.imageUrl).filter(Boolean) as string[]),
    ...stateJson.tryOnLooks.map((l) => l.imagePath),
    ...Object.values(stateJson.dollLayers.top),
    ...Object.values(stateJson.dollLayers.mid),
    ...Object.values(stateJson.dollLayers.outer),
    ...Object.values(stateJson.dollLayers.bottom),
    ...Object.values(stateJson.dollLayers.shoe),
  ];
  for (const asset of assetPaths) {
    const imgRes = await fetch(`${BASE_URL}${asset}`);
    assert.equal(imgRes.status, 200, `Asset ${asset} devolvió HTTP ${imgRes.status}`);
  }
  console.log(`   ✓ ${assetPaths.length}/${assetPaths.length} imágenes servidas con HTTP 200`);

  // Verify POST /api/critic live
  const criticRes = await fetch(`${BASE_URL}/api/critic`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Botín Chelsea Gamuza Espresso",
      category: "footwear",
      subcategory: "boots",
      primaryColor: "Espresso",
      colorHex: "#3B2B23",
      colorFamily: "earth",
      pattern: "textured",
      fabric: "Gamuza",
      fit: "regular",
      formality: 4,
      seasons: ["autumn", "winter", "spring"],
    }),
  });
  assert.equal(criticRes.status, 200, "POST /api/critic debe devolver 200");
  const criticJson = (await criticRes.json()) as { verdict: string; synergyScore: number };
  assert.ok(
    criticJson.verdict === "comprar" || criticJson.verdict === "evaluar",
    `Veredicto inesperado: ${criticJson.verdict}`
  );
  console.log(`   ✓ POST /api/critic OK (${criticJson.verdict} · ${criticJson.synergyScore}/100)`);

  // Verify CRUD roundtrip on /api/wardrobe
  const tempId = "test-smoke-garment";
  const createRes = await fetch(`${BASE_URL}/api/wardrobe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: tempId,
      name: "Prenda Test Smoke",
      category: "outerwear",
      subcategory: "overshirt",
      primaryColor: "Marino",
      colorHex: "#1F2C3D",
      colorFamily: "dark_neutral",
      pattern: "solid",
      fabric: "Lana",
      fit: "regular",
      size: "L",
      formality: 3,
      seasons: ["autumn", "winter"],
      condition: "excellent",
      status: "wishlist",
      weightSensitive: false,
      batch: "test",
      styleTags: ["smart-casual-minimal"],
      notes: "smoke test",
    }),
  });
  assert.equal(createRes.status, 201, "POST /api/wardrobe debe devolver 201");

  const patchRes = await fetch(`${BASE_URL}/api/wardrobe`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: tempId, status: "archived" }),
  });
  assert.equal(patchRes.status, 200, "PATCH /api/wardrobe debe devolver 200");

  const delRes = await fetch(`${BASE_URL}/api/wardrobe?id=${tempId}`, {
    method: "DELETE",
  });
  assert.equal(delRes.status, 200, "DELETE /api/wardrobe debe devolver 200");
  console.log("   ✓ CRUD /api/wardrobe (POST -> PATCH -> DELETE) OK");

  console.log("\n✅ TODAS LAS VERIFICACIONES DE CLOSET ATELIER PASARON EXITOSAMENTE.");
}

main().catch((err) => {
  console.error("❌ Error en verificación:", err);
  process.exit(1);
});
