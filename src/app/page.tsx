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
import { ClosetApp, type AppStatePayload } from "@/components/ClosetApp";

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const [wardrobe, style, body, drive, tryOnLooks, dollLayers, resolvedParams] =
    await Promise.all([
      getWardrobe(),
      getStyleProfile(),
      getBodyProfile(),
      getDriveConfig(),
      getTryOnLooks(),
      getDollLayers(),
      searchParams ?? Promise.resolve({} as { tab?: string }),
    ]);

  const initialState: AppStatePayload = {
    wardrobe,
    style,
    body,
    drive,
    tryOnLooks,
    dollLayers,
    graph: buildCompatibilityGraph(wardrobe.garments, style),
    outfits: generateOutfits(wardrobe.garments, style),
    audit: buildWardrobeAudit(wardrobe.garments, style, body),
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
  };

  return <ClosetApp initialState={initialState} initialTab={resolvedParams.tab} />;
}
