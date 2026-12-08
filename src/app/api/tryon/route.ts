import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { getBodyProfile, getWardrobe } from "@/lib/storage";

export async function POST(request: NextRequest) {
  try {
    const { topId, midId, outerId, bottomId, shoeId } = (await request.json()) as {
      topId?: string;
      midId?: string;
      outerId?: string;
      bottomId?: string;
      shoeId?: string;
    };

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          requiresApiKey: true,
          error:
            "Configura GEMINI_API_KEY en Vercel → Settings → Environment Variables para generar fotos de estudio fotorrealistas on-demand.",
        },
        { status: 400 }
      );
    }

    const [wardrobe, body] = await Promise.all([getWardrobe(), getBodyProfile()]);
    const lookup = new Map(wardrobe.garments.map((g) => [g.id, g]));
    const selectedEntries: Array<{ role: string; garment: NonNullable<ReturnType<typeof lookup.get>> }> = [];
    for (const [role, id] of [
      ["Layer 1 Base Top", topId],
      ["Layer 2 Mid-Layer (worn OPEN over Layer 1)", midId],
      ["Layer 3 Outer Jacket/Coat (worn OPEN over Layer 1 & Layer 2)", outerId],
      ["Trousers", bottomId],
      ["Footwear", shoeId],
    ] as const) {
      if (id) {
        const g = lookup.get(id);
        if (g) selectedEntries.push({ role, garment: g });
      }
    }
    const selected = selectedEntries.map((e) => e.garment);

    if (selected.length === 0) {
      return NextResponse.json(
        { error: "Selecciona al menos una prenda para renderizar." },
        { status: 400 }
      );
    }

    const publicDir = path.join(process.cwd(), "public");
    const parts: Array<
      { inlineData: { mimeType: string; data: string } } | { text: string }
    > = [];

    // 1. Canonical full-body studio base figure (head to shoes, fixed framing)
    const userPhotoPath = path.join(publicDir, "images", "tryon", "chukka-0.jpg");
    const userBuf = await fs.readFile(userPhotoPath);
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: userBuf.toString("base64"),
      },
    });

    // 2. Selected garment reference photos (up to 5: Layer 1 + Layer 2 + Layer 3 + Bottom + Shoe)
    const descriptions: string[] = [];
    for (const { role, garment: g } of selectedEntries) {
      descriptions.push(`${role}: ${g.name} (${g.primaryColor}, ${g.fabric})`);
      if (g.imageUrl) {
        const imgPath = path.join(publicDir, g.imageUrl.replace(/^\//, ""));
        try {
          const buf = await fs.readFile(imgPath);
          parts.push({
            inlineData: {
              mimeType: "image/jpeg",
              data: buf.toString("base64"),
            },
          });
        } catch {
          // skip missing file
        }
      }
    }

    parts.push({
      text: [
        `Edit ONLY the clothing on the tall ${body.heightCm}cm man in the first full-body studio photograph so he wears these exact layered garments from the attached photos: ${descriptions.join("; ")}.`,
        "CRITICAL: Preserve his EXACT face, hair, hands, posture, full-body 3:4 framing from head to shoes (do NOT zoom in or crop legs/feet), and seamless warm alabaster studio backdrop (#F4F1EB). No text.",
      ].join(" "),
    });

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-image",
      contents: parts,
      config: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio: "3:4" },
      },
    });

    const candidate = response.candidates?.[0];
    const imagePart = candidate?.content?.parts?.find(
      (p) => "inlineData" in p && p.inlineData?.data
    );

    if (!imagePart || !("inlineData" in imagePart) || !imagePart.inlineData?.data) {
      return NextResponse.json(
        { error: "El modelo no devolvió una imagen válida. Intenta nuevamente." },
        { status: 502 }
      );
    }

    const mime = imagePart.inlineData.mimeType || "image/jpeg";
    return NextResponse.json({
      imageDataUrl: `data:${mime};base64,${imagePart.inlineData.data}`,
      garmentIds: selected.map((g) => g.id),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error generando Try-On";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
