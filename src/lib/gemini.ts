import { GoogleGenAI, Type } from "@google/genai";
import type {
  BodyProfile,
  CritiqueResult,
  Garment,
  ShoppingCandidateInput,
  StyleProfile,
} from "./schema";
import { evaluateCandidateLocally } from "./compatibility";

export interface MultimodalCandidateInput extends ShoppingCandidateInput {
  imageBase64?: string;
  imageMimeType?: string;
}

/**
 * Gemini 4 Neon multimodal client calibrated per Google Ecosystem best practices:
 * - Supports live mobile camera photos (base64 inlineData) in retail stores
 * - No deprecated sampling params (temperature, top_p, top_k omitted)
 * - maxOutputTokens >= 32768 to avoid hidden thinking token starvation
 * - Strict responseSchema for deterministic JSON output
 */
export async function critiqueCandidateWithGemini(
  candidate: MultimodalCandidateInput,
  wardrobe: Garment[],
  style: StyleProfile,
  body: BodyProfile
): Promise<CritiqueResult> {
  const local = evaluateCandidateLocally(candidate, wardrobe, style, body);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return local;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const promptText = [
      "Eres un estilista personal experto en armarios cápsula masculinos y curaduría minimalista (estética COS / Mr Porter / Loro Piana).",
      "Evalúa si la prenda candidata hace sentido estratégico dentro del armario real del usuario.",
      candidate.imageBase64
        ? "Se adjunta una foto real tomada en tienda u online: analiza el color real, caída, textura, logos y nivel de formalidad directamente de la imagen."
        : "",
      "",
      `PERFIL CORPORAL: ${JSON.stringify(body)}`,
      `PERFIL DE ESTILO ACTIVO: ${JSON.stringify(style)}`,
      `INVENTARIO ACTUAL: ${JSON.stringify(
        wardrobe
          .filter((g) => g.subcategory !== "underwear")
          .map((g) => ({
            id: g.id,
            name: g.name,
            category: g.category,
            subcategory: g.subcategory,
            color: g.primaryColor,
            formality: g.formality,
            status: g.status,
          }))
      )}`,
      `DATOS CANDIDATA: ${JSON.stringify({
        name: candidate.name,
        category: candidate.category,
        primaryColor: candidate.primaryColor,
        colorFamily: candidate.colorFamily,
        pattern: candidate.pattern,
        formality: candidate.formality,
        notes: candidate.notes,
      })}`,
      "",
      "Responde en español, directo, crítico y honesto. Considera la estatura (1.88 m, largo de torso) y la bajada de peso activa (97 kg -> 85 kg).",
    ]
      .filter(Boolean)
      .join("\n");

    const contents = candidate.imageBase64
      ? [
          {
            inlineData: {
              mimeType: candidate.imageMimeType || "image/jpeg",
              data: candidate.imageBase64,
            },
          },
          { text: promptText },
        ]
      : promptText;

    const response = await ai.models.generateContent({
      model: "gemini-4-neon",
      contents,
      config: {
        maxOutputTokens: 32768,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verdict: { type: Type.STRING, enum: ["comprar", "evaluar", "descartar"] },
            synergyScore: { type: Type.INTEGER },
            headline: { type: Type.STRING },
            pros: { type: Type.ARRAY, items: { type: Type.STRING } },
            cons: { type: Type.ARRAY, items: { type: Type.STRING } },
            bodyFitAdvice: { type: Type.STRING },
            weightTransitionAdvice: { type: Type.STRING },
          },
          required: [
            "verdict",
            "synergyScore",
            "headline",
            "pros",
            "cons",
            "bodyFitAdvice",
            "weightTransitionAdvice",
          ],
        },
      },
    });

    const text = response.text;
    if (!text) return local;
    const parsed = JSON.parse(text) as Partial<CritiqueResult>;

    return {
      ...local,
      verdict: parsed.verdict ?? local.verdict,
      synergyScore: parsed.synergyScore ?? local.synergyScore,
      headline: parsed.headline ?? local.headline,
      pros: parsed.pros?.length ? parsed.pros : local.pros,
      cons: parsed.cons?.length ? parsed.cons : local.cons,
      bodyFitAdvice: parsed.bodyFitAdvice ?? local.bodyFitAdvice,
      weightTransitionAdvice:
        parsed.weightTransitionAdvice ?? local.weightTransitionAdvice,
      poweredBy: "gemini-4-neon",
    };
  } catch {
    return local;
  }
}
