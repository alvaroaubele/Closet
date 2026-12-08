#!/usr/bin/env npx tsx
/**
 * O(N) Single-Garment Plate Renderer.
 * Renders ONLY garments that do not yet have a canonical studio plate aligned to `chukka-0.jpg`.
 * After running this, `scripts/build-doll-layers.py` slices each plate into reusable
 * Top / Bottom / Shoe layers so N garments unlock T x B x S combinations at $0 per combo.
 */
import { promises as fs } from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { getWardrobe } from "../src/lib/storage";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const PLATES_DIR = path.join(PUBLIC_DIR, "images", "tryon", "plates");

interface SingleTarget {
  garmentId: string;
  role: "top" | "bottom" | "footwear";
  filename: string;
}

const SINGLE_TARGETS: SingleTarget[] = [
  { garmentId: "b2-02", role: "footwear", filename: "shoe-b2-02.jpg" },
  { garmentId: "b2-06", role: "footwear", filename: "shoe-b2-06.jpg" },
  { garmentId: "b2-07", role: "footwear", filename: "shoe-b2-07.jpg" },
  { garmentId: "b3-09", role: "top", filename: "top-b3-09.jpg" },
  { garmentId: "b3-10", role: "top", filename: "top-b3-10.jpg" },
  { garmentId: "b3-04", role: "bottom", filename: "bottom-b3-04.jpg" },
];

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Falta GEMINI_API_KEY");
    process.exit(1);
  }
  await fs.mkdir(PLATES_DIR, { recursive: true });
  const ai = new GoogleGenAI({ apiKey });
  const wardrobe = await getWardrobe();
  const gMap = new Map(wardrobe.garments.map((g) => [g.id, g]));
  const basePlate = await fs.readFile(
    path.join(PUBLIC_DIR, "images", "tryon", "chukka-0.jpg")
  );

  for (const t of SINGLE_TARGETS) {
    const outPath = path.join(PLATES_DIR, t.filename);
    try {
      await fs.access(outPath);
      console.log(`↷ Ya existe ${t.filename}`);
      continue;
    } catch {
      // render once
    }

    const g = gMap.get(t.garmentId);
    if (!g || !g.imageUrl) continue;
    const gBuf = await fs.readFile(
      path.join(PUBLIC_DIR, g.imageUrl.replace(/^\//, ""))
    );

    const rolePrompt =
      t.role === "footwear"
        ? `ONLY replace the shoes on his feet with the exact footwear from Image 2 (${g.name}, ${g.primaryColor}). Keep his face, black t-shirt, sand-beige chinos, hands, posture, full-body 3:4 framing, and warm alabaster background 100% IDENTICAL to Image 1.`
        : t.role === "bottom"
        ? `ONLY replace the trousers on his legs with the exact trousers from Image 2 (${g.name}, ${g.primaryColor}), with his black t-shirt cleanly TUCKED IN at the waistband so the trouser waistband is fully visible. Keep his face, hair, hands, dark chukka boots, posture, full-body 3:4 framing, and warm alabaster background 100% IDENTICAL to Image 1.`
        : `ONLY replace his black t-shirt with the exact top from Image 2 (${g.name}, ${g.primaryColor}). Keep his face, hair, hands, sand-beige chinos, dark chukka boots, posture, full-body 3:4 framing, and warm alabaster background 100% IDENTICAL to Image 1.`;

    console.log(`Renderizando placa única O(N): ${t.filename} (${g.name})…`);
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-image",
      contents: [
        { inlineData: { mimeType: "image/jpeg", data: basePlate.toString("base64") } },
        { inlineData: { mimeType: "image/jpeg", data: gBuf.toString("base64") } },
        {
          text: `SINGLE-GARMENT STUDIO PLATE (STRICT 0-PIXEL ALIGNMENT TO IMAGE 1). ${rolePrompt} Full body head to shoes clearly visible, no text.`,
        },
      ],
      config: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio: "3:4" },
      },
    });

    const imgPart = response.candidates?.[0]?.content?.parts?.find(
      (p) => "inlineData" in p && p.inlineData?.data
    );
    if (!imgPart || !("inlineData" in imgPart) || !imgPart.inlineData?.data) {
      console.error(`  ✗ Falló ${t.filename}`);
      continue;
    }

    await fs.writeFile(outPath, Buffer.from(imgPart.inlineData.data, "base64"));
    console.log(`  ✓ Guardado ${t.filename}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
