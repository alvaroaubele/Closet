import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { getWardrobe } from "@/lib/storage";

const ZONE_INSTRUCTIONS: Record<string, string> = {
  top: "ONLY replace the black t-shirt on his torso with the exact top/shirt from the second photo (matching its exact color, collar, neckline, print/logo if any, sleeve length, and fabric texture). Keep his EXACT head, face, hair, neck, arms, hands, sand-beige chinos, dark espresso chukka boots, posture, camera framing, and studio background 100% IDENTICAL pixel-for-pixel to the first photo.",
  bottom:
    "ONLY replace the sand-beige chinos on his legs with the exact trousers/chinos from the second photo (matching its exact color, cut, fabric, and drape). Keep his EXACT head, face, hair, black t-shirt, arms, hands, dark espresso chukka boots, posture, camera framing, and studio background 100% IDENTICAL pixel-for-pixel to the first photo.",
  footwear:
    "ONLY replace the dark espresso chukka boots on his feet with the exact shoes/sneakers/boots from the second photo (matching their exact silhouette, sole, laces, stripes/details, and color). Keep his EXACT head, face, hair, black t-shirt, sand-beige chinos, hands, posture, camera framing, and studio background 100% IDENTICAL pixel-for-pixel to the first photo.",
  outerwear:
    "ONLY add the exact jacket/overshirt/outerwear from the second photo worn naturally open over his black t-shirt. Keep his EXACT head, face, hair, sand-beige chinos, dark espresso chukka boots, posture, camera framing, and studio background 100% IDENTICAL pixel-for-pixel to the first photo.",
};

export async function POST(request: NextRequest) {
  try {
    const { garmentId } = (await request.json()) as { garmentId?: string };

    if (!garmentId) {
      return NextResponse.json(
        { error: "Falta garmentId para generar la capa." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          requiresApiKey: true,
          error:
            "Configura GEMINI_API_KEY en Vercel → Settings → Environment Variables para capturar capas reales de prendas.",
        },
        { status: 400 }
      );
    }

    const wardrobe = await getWardrobe();
    const garment = wardrobe.garments.find((g) => g.id === garmentId);
    if (!garment || !garment.imageUrl) {
      return NextResponse.json(
        { error: "Prenda no encontrada o sin fotografía asociada." },
        { status: 404 }
      );
    }

    const publicDir = path.join(process.cwd(), "public");
    const basePlatePath = path.join(publicDir, "images", "tryon", "chukka-0.jpg");
    const garmentPath = path.join(publicDir, garment.imageUrl.replace(/^\//, ""));

    const [baseBuf, garmentBuf] = await Promise.all([
      fs.readFile(basePlatePath),
      fs.readFile(garmentPath),
    ]);

    const zoneInstruction =
      ZONE_INSTRUCTIONS[garment.category] ?? ZONE_INSTRUCTIONS.top;

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: baseBuf.toString("base64"),
          },
        },
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: garmentBuf.toString("base64"),
          },
        },
        {
          text: [
            "VIRTUAL TRY-ON SINGLE-GARMENT EDIT (STRICT PIXEL ALIGNMENT).",
            "Image 1 is the canonical full-body studio photograph (head to shoes, 3:4 portrait).",
            `Image 2 is the target garment: ${garment.name} (${garment.primaryColor}, ${garment.fabric}).`,
            zoneInstruction,
            "CRITICAL: Output MUST maintain the exact 3:4 full-body framing from head to shoes (do NOT zoom in or crop legs/feet). No text, no watermarks.",
          ].join(" "),
        },
      ],
      config: {
        responseModalities: ["IMAGE"],
      },
    });

    const imagePart = response.candidates?.[0]?.content?.parts?.find(
      (p) => "inlineData" in p && p.inlineData?.data
    );

    if (!imagePart || !("inlineData" in imagePart) || !imagePart.inlineData?.data) {
      return NextResponse.json(
        { error: "Gemini no devolvió una capa de imagen válida. Intenta nuevamente." },
        { status: 502 }
      );
    }

    const mime = imagePart.inlineData.mimeType || "image/jpeg";
    return NextResponse.json({
      garmentId: garment.id,
      zone: garment.category,
      alignedImageDataUrl: `data:${mime};base64,${imagePart.inlineData.data}`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error generando capa de prenda";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
