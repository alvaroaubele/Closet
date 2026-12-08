#!/usr/bin/env npx tsx
/**
 * Batch Studio Renderer for Closet Atelier.
 * Renders real, head-to-toe studio photographs for all active Batch 1 & Batch 2
 * garments (real shoes: Chukka, Renzo Costa, Derby Cognac, Adidas Superstar;
 * real chinos: Beige Arena, Verde Pizarra; real tees: Negra, Blanca, Salvia)
 * using GEMINI_API_KEY and updates data/tryon-looks.json.
 */
import { promises as fs } from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { getWardrobe } from "../src/lib/storage";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const TRYON_DIR = path.join(PUBLIC_DIR, "images", "tryon");
const LOOKS_PATH = path.join(ROOT, "data", "tryon-looks.json");

interface RenderTarget {
  id: string;
  filename: string;
  title: string;
  garmentIds: [string, string, string]; // [topId, bottomId, shoeId]
  occasion: string;
  season: string;
  notes: string;
}

const TARGETS: RenderTarget[] = [
  {
    id: "tryon-black-slate-nautico",
    filename: "black-slate-nautico.jpg",
    title: "Smart-Casual · Polera Negra + Chino Verde Pizarra + Náutico Renzo Costa",
    garmentIds: ["b1-08", "b1-09", "b2-03"],
    occasion: "Smart-Casual Diario / Tarde",
    season: "Primavera · Verano · Otoño",
    notes: "Tus Náuticos Renzo Costa de gamuza taupe equilibran el chino verde pizarra con la polera negra Uniqlo.",
  },
  {
    id: "tryon-white-beige-nautico",
    filename: "white-beige-nautico.jpg",
    title: "Verano Limpio · Polera Blanca + Chino Beige Arena + Náutico Renzo Costa",
    garmentIds: ["b1-05", "b1-10", "b2-03"],
    occasion: "Verano Elegante / Terraza",
    season: "Primavera · Verano",
    notes: "Paleta luminosa de verano con tus Náuticos Renzo Costa reales.",
  },
  {
    id: "tryon-sage-slate-superstar",
    filename: "sage-slate-superstar.jpg",
    title: "Tonal Urbano · Polera Salvia + Chino Verde Pizarra + Adidas Superstar",
    garmentIds: ["b1-04", "b1-09", "b2-05"],
    occasion: "Casual Limpio / Fin de Semana",
    season: "Primavera · Verano · Otoño",
    notes: "Armonía tonal en verdes con tus Adidas Superstar blancas con rayas negras.",
  },
  {
    id: "tryon-white-slate-chukka",
    filename: "white-slate-chukka.jpg",
    title: "Otoño Minimal · Polera Blanca + Chino Verde Pizarra + Chukka Espresso",
    garmentIds: ["b1-05", "b1-09", "b2-01"],
    occasion: "Smart-Casual Oficina / Cena",
    season: "Otoño · Invierno · Primavera",
    notes: "Tus Botines Chukka Espresso elevan la combinación fresca de blanco y verde pizarra.",
  },
  {
    id: "tryon-black-beige-derby",
    filename: "black-beige-derby.jpg",
    title: "Elegante Pulido · Polera Negra + Chino Beige Arena + Derby Cognac",
    garmentIds: ["b1-08", "b1-10", "b2-04"],
    occasion: "Smart-Casual Elevado / Oficina",
    season: "Todo el año",
    notes: "Tus Derby formales cuero cognac aportan estructura y calidez al chino arena.",
  },
  {
    id: "tryon-white-beige-superstar",
    filename: "white-beige-superstar.jpg",
    title: "Casual Cápsula · Polera Blanca + Chino Beige Arena + Adidas Superstar",
    garmentIds: ["b1-05", "b1-10", "b2-05"],
    occasion: "Casual Diario / Viaje",
    season: "Primavera · Verano",
    notes: "Básico atemporal luminoso con tus Adidas Superstar reales.",
  },
];

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Falta GEMINI_API_KEY en el entorno.");
    process.exit(1);
  }

  const ai = new GoogleGenAI({ apiKey });
  const wardrobe = await getWardrobe();
  const gMap = new Map(wardrobe.garments.map((g) => [g.id, g]));
  const basePlate = await fs.readFile(path.join(TRYON_DIR, "chukka-0.jpg"));

  const existingLooks = JSON.parse(await fs.readFile(LOOKS_PATH, "utf-8"));
  const looksById = new Map<string, Record<string, unknown>>(
    existingLooks.map((l: { id: string }) => [l.id, l])
  );

  for (const target of TARGETS) {
    const outPath = path.join(TRYON_DIR, target.filename);
    const items = target.garmentIds
      .map((id) => gMap.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    console.log(`Renderizando ${target.id} (${items.map((i) => i.name).join(" + ")})…`);

    const parts: Array<
      { inlineData: { mimeType: string; data: string } } | { text: string }
    > = [
      {
        inlineData: {
          mimeType: "image/jpeg",
          data: basePlate.toString("base64"),
        },
      },
    ];

    for (const item of items) {
      if (item.imageUrl) {
        const buf = await fs.readFile(
          path.join(PUBLIC_DIR, item.imageUrl.replace(/^\//, ""))
        );
        parts.push({
          inlineData: { mimeType: "image/jpeg", data: buf.toString("base64") },
        });
      }
    }

    parts.push({
      text: [
        "Full-body solo editorial fashion studio portrait (FRONT VIEW, 3:4 portrait) of the EXACT tall 188cm man from Image 1.",
        `Dress him in these EXACT garments from the attached reference photos: Top = ${items[0]?.name} (${items[0]?.primaryColor}), Trousers = ${items[1]?.name} (${items[1]?.primaryColor}), Footwear = ${items[2]?.name} (${items[2]?.primaryColor}).`,
        "CRITICAL: Keep his EXACT face, black hair, hands, posture, full-body framing from head to shoes (BOTH SHOES COMPLETELY VISIBLE ON THE FLOOR, do NOT zoom in or crop legs), and seamless warm alabaster studio backdrop (#F4F1EB). COS / Mr Porter lookbook photography, no text.",
      ].join(" "),
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-image",
      contents: parts,
      config: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio: "3:4" },
      },
    });

    const imgPart = response.candidates?.[0]?.content?.parts?.find(
      (p) => "inlineData" in p && p.inlineData?.data
    );

    if (!imgPart || !("inlineData" in imgPart) || !imgPart.inlineData?.data) {
      console.error(`  ✗ Falló ${target.id}`);
      continue;
    }

    await fs.writeFile(
      outPath,
      Buffer.from(imgPart.inlineData.data, "base64")
    );
    console.log(`  ✓ Guardado ${target.filename}`);

    looksById.set(target.id, {
      id: target.id,
      title: target.title,
      garmentIds: target.garmentIds,
      imagePath: `/images/tryon/${target.filename}`,
      occasion: target.occasion,
      season: target.season,
      notes: target.notes,
    });
  }

  await fs.writeFile(
    LOOKS_PATH,
    JSON.stringify(Array.from(looksById.values()), null, 2) + "\n",
    "utf-8"
  );
  console.log("Actualizado data/tryon-looks.json exitosamente.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
