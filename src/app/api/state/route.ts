import { NextResponse } from "next/server";
import {
  buildCompatibilityGraph,
  buildWardrobeAudit,
  generateOutfits,
} from "@/lib/compatibility";
import {
  getBodyProfile,
  getDollLayers,
  getDriveConfig,
  getStyleProfile,
  getTryOnLooks,
  getWardrobe,
} from "@/lib/storage";

export async function GET() {
  try {
    const [wardrobe, style, body, drive, tryOnLooks, dollLayers] =
      await Promise.all([
        getWardrobe(),
        getStyleProfile(),
        getBodyProfile(),
        getDriveConfig(),
        getTryOnLooks(),
        getDollLayers(),
      ]);

    const graph = buildCompatibilityGraph(wardrobe.garments, style);
    const outfits = generateOutfits(wardrobe.garments, style);
    const audit = buildWardrobeAudit(wardrobe.garments, style, body);

    return NextResponse.json({
      wardrobe,
      style,
      body,
      drive,
      tryOnLooks,
      dollLayers,
      graph,
      outfits,
      audit,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load state";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
