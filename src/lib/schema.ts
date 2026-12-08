import { z } from "zod";

export const CategorySchema = z.enum([
  "top",
  "bottom",
  "outerwear",
  "footwear",
  "accessory",
]);

export const SeasonSchema = z.enum(["spring", "summer", "autumn", "winter"]);

export const FitSchema = z.enum(["slim", "regular", "relaxed", "oversized"]);

export const ConditionSchema = z.enum(["excellent", "good", "fair", "worn"]);

export const GarmentStatusSchema = z.enum([
  "active",
  "consider_remove",
  "archived",
  "wishlist",
]);

export const ColorFamilySchema = z.enum([
  "neutral",
  "dark_neutral",
  "earth",
  "cool",
  "warm",
  "bright",
]);

export const GarmentSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  category: CategorySchema,
  subcategory: z.string().min(1),
  brand: z.string().optional(),
  primaryColor: z.string().min(1),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  colorFamily: ColorFamilySchema,
  pattern: z.enum(["solid", "textured", "striped", "checked", "graphic"]),
  fabric: z.string().min(1),
  fit: FitSchema,
  size: z.string().min(1),
  formality: z.number().int().min(1).max(5),
  seasons: z.array(SeasonSchema).min(1),
  condition: ConditionSchema,
  status: GarmentStatusSchema,
  weightSensitive: z.boolean().default(false),
  batch: z.string().default("manual"),
  imageUrl: z.string().optional(),
  driveFileId: z.string().optional(),
  styleTags: z.array(z.string()).default([]),
  notes: z.string().default(""),
  layer: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
});

export type Garment = z.infer<typeof GarmentSchema>;

const MID_LAYER_SUBCATEGORIES = new Set([
  "hoodie",
  "sweater",
  "cardigan",
  "sweatshirt",
  "knitwear",
  "vest",
  "fleece",
  "pullover",
  "midlayer",
]);

export function getUpperBodyLayer(garment: Garment): 1 | 2 | 3 | null {
  if (garment.layer) return garment.layer;
  if (garment.category === "top") return 1;
  if (garment.category === "outerwear") {
    return MID_LAYER_SUBCATEGORIES.has(garment.subcategory.toLowerCase()) ? 2 : 3;
  }
  return null;
}

export const WardrobeFileSchema = z.object({
  meta: z.object({
    batchCount: z.number().int().min(0),
    isSampleData: z.boolean(),
    lastUpdated: z.string(),
    note: z.string().optional(),
  }),
  garments: z.array(GarmentSchema),
});

export type WardrobeFile = z.infer<typeof WardrobeFileSchema>;

export const StyleSlidersSchema = z.object({
  minimalism: z.number().min(0).max(100),
  formality: z.number().min(0).max(100),
  versatility: z.number().min(0).max(100),
  structure: z.number().min(0).max(100),
  colorRestraint: z.number().min(0).max(100),
});

export const StylePresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  sliders: StyleSlidersSchema,
});

export const StyleProfileSchema = z.object({
  activePresetId: z.string(),
  activeSeason: z.enum(["all", "spring", "summer", "autumn", "winter"]),
  sliders: StyleSlidersSchema,
  corePalette: z.array(
    z.object({
      name: z.string(),
      hex: z.string(),
      role: z.enum(["base", "neutral", "accent"]),
    })
  ),
  presets: z.array(StylePresetSchema),
  curationPrinciples: z.array(z.string()),
});

export type StyleProfile = z.infer<typeof StyleProfileSchema>;

export const BodyProfileSchema = z.object({
  heightCm: z.number().min(120).max(230),
  currentWeightKg: z.number().min(40).max(200),
  targetWeightKg: z.number().min(40).max(200),
  weightTrend: z.enum(["losing_rapidly", "losing_gradually", "stable", "gaining"]),
  transitionHorizonMonths: z.number().min(0).max(36),
  skinTone: z.object({
    summer: z.string(),
    winter: z.string(),
    undertone: z.string(),
    contrast: z.string(),
  }),
  hairColor: z.string(),
  eyeColor: z.string(),
  sizes: z.object({
    shoesEu: z.number(),
    shoesUs: z.number(),
    pantsFr: z.string(),
    pantsUs: z.string(),
    tops: z.string(),
    underwear: z.string(),
  }),
  fitNotes: z.array(z.string()),
  avatar: z.object({
    mode: z.enum(["calibrated_mockup", "real_photos"]),
    imagePath: z.string(),
    driveFileId: z.string().optional(),
    updatedAt: z.string(),
  }),
});

export type BodyProfile = z.infer<typeof BodyProfileSchema>;

export interface PairConnection {
  sourceId: string;
  targetId: string;
  score: number;
  reasons: string[];
}

export interface OutfitCombination {
  id: string;
  title: string;
  garmentIds: string[];
  score: number;
  occasion: string;
  rationale: string;
}

export interface ShoppingCandidateInput {
  name: string;
  category: Garment["category"];
  subcategory: string;
  primaryColor: string;
  colorHex: string;
  colorFamily: Garment["colorFamily"];
  pattern: Garment["pattern"];
  fabric: string;
  fit: Garment["fit"];
  formality: number;
  seasons: Garment["seasons"];
  priceNote?: string;
  notes?: string;
}

export interface CritiqueResult {
  verdict: "comprar" | "evaluar" | "descartar";
  synergyScore: number;
  headline: string;
  pros: string[];
  cons: string[];
  bodyFitAdvice: string;
  weightTransitionAdvice: string;
  compatibleGarments: { garment: Garment; score: number; reasons: string[] }[];
  suggestedOutfits: { title: string; garments: Garment[]; score: number }[];
  poweredBy: "gemini-4-neon" | "local-graph-engine";
}
