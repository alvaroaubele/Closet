import { GoogleGenAI, Type } from "@google/genai";
import type {
  BodyProfile,
  CritiqueResult,
  Garment,
  ShoppingCandidateInput,
  StyleProfile,
} from "./schema";
import { evaluateCandidateLocally } from "./compatibility";

/**
 * Gemini 4 Neon client calibrated per Google Ecosystem best practices:
 * - No deprecated sampling params (temperature, top_p, top_k omitted)
 * - maxOutputTokens >= 32768 to avoid hidden thinking token starvation
 * - Strict responseSchema for deterministic JSON output
 */
export async function critiqueCandidateWithGemini(
  candidate: ShoppingCandidateInput,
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
    const prompt = [
      "Eres un estilista personal experto en armarios cápsula masculinos y curaduría minimalista.",
      "Evalúa si la prenda candidata hace sentido estratégico dentro del armario real del usuario.",
      "",
      `PERFIL CORPORAL: ${JSON.stringify(body)}`,
      `PERFIL DE ESTILO ACTIVO: ${JSON.stringify(style)}`,
      `INVENTARIO ACTUAL: ${JSON.stringify(wardrobe.map((g) => ({ id: g.id, name: g.name, category: g.category, subcategory: g.subcategory, color: g.primaryColor, formality: g.formality, status: g.status })))}`,
      `PRENDA CANDIDATA: ${JSON.stringify(candidate)}`,
      "",
      "Responde en español, directo, crítico y honesto. Considera la estatura (1.88 m) y la bajada de peso activa (97 kg -> 85 kg).",
    ].join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-4-neon",
      contents: prompt,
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
