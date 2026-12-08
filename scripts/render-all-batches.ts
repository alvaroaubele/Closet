#!/usr/bin/env npx tsx
/**
 * Batch Studio Renderer for Closet Atelier (gemini-3.1-flash-image, 3:4 full-body).
 * Skips already-rendered looks on disk so zero quota is wasted.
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
  garmentIds: [string, string, string];
  occasion: string;
  season: string;
  notes: string;
}

const TARGETS: RenderTarget[] = [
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
  {
    id: "tryon-polo-cream-navy-nautico",
    filename: "polo-cream-navy-nautico.jpg",
    title: "Smart-Casual Top · Polo Crema Acanalado + Pantalón Azul Marino + Náutico",
    garmentIds: ["b3-14", "b3-06", "b2-03"],
    occasion: "Smart-Casual / Cena / Oficina Verano",
    season: "Primavera · Verano · Otoño",
    notes: "Una de tus mejores combinaciones: textura acanalada crema, base azul marino limpia y Náuticos Renzo Costa.",
  },
  {
    id: "tryon-shirt-white-charcoal-derby",
    filename: "shirt-white-charcoal-derby.jpg",
    title: "Oficina Verano · Camisa Blanca RL + Chino Gris Carbón Dockers + Derby Cognac",
    garmentIds: ["b3-16", "b3-04", "b2-04"],
    occasion: "Oficina / Reunión / Evento Smart",
    season: "Primavera · Verano · Otoño",
    notes: "El chino carbón Dockers + camisa blanca Polo RL y Derby Cognac definen tu rango más formal.",
  },
  {
    id: "tryon-polo-white-linen-nautico",
    filename: "polo-white-linen-nautico.jpg",
    title: "Resort Minimal · Polo Blanco Texturizado + Pantalón Lino Salvia + Náutico",
    garmentIds: ["b3-08", "b3-02", "b2-03"],
    occasion: "Verano / Terraza / Fin de Semana",
    season: "Primavera · Verano",
    notes: "El lino con cordón verde salvia acompaña perfecto tu transición 97 → 85 kg con estética relajada de lujo.",
  },
  {
    id: "tryon-striped-navy-chukka",
    filename: "striped-navy-chukka.jpg",
    title: "Entretiempo · Polera Rayas Salvia RL + Chino Marino + Chukka Espresso",
    garmentIds: ["b3-07", "b3-11", "b2-01"],
    occasion: "Smart-Casual Diario / Entretiempo",
    season: "Primavera · Otoño",
    notes: "Rayas sobrias Polo RL equilibradas con chino azul marino y tus Botines Chukka Espresso.",
  },
  {
    id: "tryon-salmon-navy-superstar",
    filename: "salmon-navy-superstar.jpg",
    title: "Verano Cálido · Polera Salmón + Pantalón Marino + Adidas Superstar",
    garmentIds: ["b3-03", "b3-06", "b2-05"],
    occasion: "Casual Urbano / Tarde de Verano",
    season: "Primavera · Verano",
    notes: "El salmón empolvado potencia tu piel tostada de verano anclado por el azul marino.",
  },
  {
    id: "tryon-hoodie-charcoal-superstar",
    filename: "hoodie-charcoal-superstar.jpg",
    title: "Capas Casual · Polerón Cierre Gris + Chino Carbón Dockers + Superstar",
    garmentIds: ["b3-19", "b3-04", "b2-05"],
    occasion: "Viaje / Casual Fin de Semana",
    season: "Otoño · Invierno · Primavera",
    notes: "Escala monocromática en grises con tu polerón abierto sobre polera blanca y Adidas Superstar.",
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
    try {
      await fs.access(outPath);
      console.log(`↷ Ya existe ${target.filename}, omitiendo.`);
      continue;
    } catch {
      // render it
    }

    const items = target.garmentIds
      .map((id) => gMap.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    console.log(`Renderizando ${target.id}…`);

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
        `Dress him in these EXACT garments from the attached reference photos: Top/Layer = ${items[0]?.name} (${items[0]?.primaryColor}), Trousers = ${items[1]?.name} (${items[1]?.primaryColor}), Footwear = ${items[2]?.name} (${items[2]?.primaryColor}).`,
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
  console.log(`\nTotal renders en data/tryon-looks.json: ${looksById.size}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
