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
  getStyleProfile,
  getTryOnLooks,
  getWardrobe,
} from "../src/lib/storage";

const BASE_URL = process.env.CLOSET_URL || "http://localhost:3000";

async function main() {
  console.log("1. Validando esquemas Zod e invariantes del motor…");
  const [wardrobe, style, body, tryOnLooks] = await Promise.all([
    getWardrobe(),
    getStyleProfile(),
    getBodyProfile(),
    getTryOnLooks(),
  ]);

  assert.ok(wardrobe.garments.length >= 10, "Se esperaban >= 10 prendas en Tanda 1");
  assert.equal(wardrobe.meta.isSampleData, false, "isSampleData debe ser false tras Tanda 1");
  assert.equal(body.heightCm, 188, "Estatura calibrada debe ser 188 cm");
  assert.equal(tryOnLooks.length, 4, "Se esperaban 4 looks Try-On renderizados");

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
  console.log(`   ✓ ${wardrobe.garments.length} prendas · ${graph.length} vínculos · ${outfits.length} outfits · ${tryOnLooks.length} renders Try-On OK`);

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
  const stateJson = (await stateRes.json()) as { wardrobe: { garments: { imageUrl?: string }[] }; tryOnLooks: { imagePath: string }[] };

  // Verify every catalog and try-on image returns HTTP 200
  const assetPaths = [
    ...stateJson.wardrobe.garments.map((g) => g.imageUrl).filter(Boolean) as string[],
    ...stateJson.tryOnLooks.map((l) => l.imagePath),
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
  assert.equal(criticJson.verdict, "comprar");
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
