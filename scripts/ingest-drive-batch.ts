#!/usr/bin/env npx tsx
/**
 * Progressive Batch Ingestion Pipeline for Closet Project
 * Reads images from Google Drive `Closet Project/01_inbox`, downloads them into
 * `public/catalog/`, optionally tags them with Gemini 4 Hydrogen Vision when
 * GEMINI_API_KEY is available, updates `data/wardrobe.json`, and moves processed
 * files into `02_catalog/`.
 */
import { execFileSync } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";
import { GarmentSchema, type Garment, type WardrobeFile } from "../src/lib/schema";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data");
const CATALOG_PUBLIC_DIR = path.join(ROOT, "public", "catalog");

interface DriveFile {
  id: string;
  name: string;
  mimeType?: string;
}

function runGdrive(args: string[]): string {
  return execFileSync("gdrive", args, { encoding: "utf-8" });
}

async function analyzeWithGemini(
  imageBuffer: Buffer,
  mimeType: string,
  filename: string
): Promise<Partial<Garment> | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: [
      {
        inlineData: {
          mimeType,
          data: imageBuffer.toString("base64"),
        },
      },
      {
        text: `Cataloga esta prenda masculina para un armario inteligente (archivo: ${filename}). Devuelve JSON estricto en español.`,
      },
    ],
    config: {
      maxOutputTokens: 32768,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          category: { type: Type.STRING, enum: ["top", "bottom", "outerwear", "footwear", "accessory"] },
          subcategory: { type: Type.STRING },
          primaryColor: { type: Type.STRING },
          colorHex: { type: Type.STRING },
          colorFamily: { type: Type.STRING, enum: ["neutral", "dark_neutral", "earth", "cool", "warm", "bright"] },
          pattern: { type: Type.STRING, enum: ["solid", "textured", "striped", "checked", "graphic"] },
          fabric: { type: Type.STRING },
          fit: { type: Type.STRING, enum: ["slim", "regular", "relaxed", "oversized"] },
          formality: { type: Type.INTEGER },
          seasons: { type: Type.ARRAY, items: { type: Type.STRING } },
          notes: { type: Type.STRING },
        },
        required: [
          "name",
          "category",
          "subcategory",
          "primaryColor",
          "colorHex",
          "colorFamily",
          "pattern",
          "fabric",
          "fit",
          "formality",
          "seasons",
        ],
      },
    },
  });

  if (!response.text) return null;
  return JSON.parse(response.text) as Partial<Garment>;
}

async function main() {
  const driveConfig = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, "drive-config.json"), "utf-8")
  );
  const wardrobe: WardrobeFile = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, "wardrobe.json"), "utf-8")
  );

  const rawList = runGdrive([
    "readonly",
    "ls",
    driveConfig.folders.inbox,
    "--json",
  ]);
  const parsedList = JSON.parse(rawList);
  const files: DriveFile[] = Array.isArray(parsedList)
    ? parsedList
    : parsedList.files ?? [];

  const images = files.filter((f) =>
    /\.(jpe?g|png|webp|heic)$/i.test(f.name)
  );

  if (images.length === 0) {
    console.log("No hay fotos nuevas en 01_inbox/.");
    return;
  }

  await fs.mkdir(CATALOG_PUBLIC_DIR, { recursive: true });
  const batchNumber = wardrobe.meta.batchCount + 1;
  const batchLabel = `batch-${String(batchNumber).padStart(2, "0")}`;

  // Replace sample data on the very first real batch
  const baseGarments = wardrobe.meta.isSampleData ? [] : wardrobe.garments;
  const added: Garment[] = [];

  for (const file of images) {
    const ext = path.extname(file.name).toLowerCase() || ".jpg";
    const id = `g-${Date.now().toString().slice(-4)}-${added.length + 1}`;
    const localName = `${id}${ext}`;
    const localPath = path.join(CATALOG_PUBLIC_DIR, localName);

    console.log(`Descargando ${file.name} -> public/catalog/${localName}`);
    runGdrive(["readonly", "download", file.id, "--out", localPath]);

    const buffer = await fs.readFile(localPath);
    const mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
    const aiMeta = await analyzeWithGemini(buffer, mimeType, file.name);

    const garment = GarmentSchema.parse({
      id,
      name: aiMeta?.name ?? file.name.replace(/\.[^.]+$/, ""),
      category: aiMeta?.category ?? "top",
      subcategory: aiMeta?.subcategory ?? "prenda",
      primaryColor: aiMeta?.primaryColor ?? "Por clasificar",
      colorHex:
        aiMeta?.colorHex && /^#[0-9A-Fa-f]{6}$/.test(aiMeta.colorHex)
          ? aiMeta.colorHex
          : "#8C877E",
      colorFamily: aiMeta?.colorFamily ?? "neutral",
      pattern: aiMeta?.pattern ?? "solid",
      fabric: aiMeta?.fabric ?? "Por confirmar",
      fit: aiMeta?.fit ?? "regular",
      size: "L",
      formality: aiMeta?.formality ?? 3,
      seasons: aiMeta?.seasons?.length ? aiMeta.seasons : ["spring", "autumn"],
      condition: "good",
      status: "active",
      weightSensitive: (aiMeta?.category ?? "top") === "bottom",
      batch: batchLabel,
      imageUrl: `/catalog/${localName}`,
      driveFileId: file.id,
      styleTags: ["smart-casual-minimal"],
      notes: aiMeta?.notes ?? `Importado desde Drive (${file.name})`,
    });

    added.push(garment);
    runGdrive(["mutate", "mv", file.id, driveConfig.folders.catalog]);
  }

  const updated: WardrobeFile = {
    meta: {
      batchCount: batchNumber,
      isSampleData: false,
      lastUpdated: new Date().toISOString().slice(0, 10),
      note: `Última ingesta: ${batchLabel} (${added.length} prendas).`,
    },
    garments: [...added, ...baseGarments],
  };

  await fs.writeFile(
    path.join(DATA_DIR, "wardrobe.json"),
    JSON.stringify(updated, null, 2) + "\n",
    "utf-8"
  );

  driveConfig.lastSyncedAt = new Date().toISOString();
  await fs.writeFile(
    path.join(DATA_DIR, "drive-config.json"),
    JSON.stringify(driveConfig, null, 2) + "\n",
    "utf-8"
  );

  console.log(`Ingesta completada: ${added.length} prendas añadidas en ${batchLabel}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
