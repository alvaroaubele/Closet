import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { getBodyProfile, getWardrobe } from "@/lib/storage";

export async function POST(request: NextRequest) {
  try {
    const { topId, bottomId, shoeId } = (await request.json()) as {
      topId?: string;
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
    const selected = [topId, bottomId, shoeId]
      .map((id) => (id ? lookup.get(id) : undefined))
      .filter((g): g is NonNullable<typeof g> => Boolean(g));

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

    // 1. User reference portrait
    const userPhotoPath = path.join(publicDir, "images", "user-reference.jpg");
    const userBuf = await fs.readFile(userPhotoPath);
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: userBuf.toString("base64"),
      },
    });

    // 2. Selected garment reference photos (up to 3)
    const descriptions: string[] = [];
    for (const g of selected.slice(0, 3)) {
      descriptions.push(`${g.category}: ${g.name} (${g.primaryColor}, ${g.fabric})`);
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
        `Full-body solo editorial fashion studio portrait of ONLY the tall ${body.heightCm}cm man from the first reference photo (remove any other people; keep his exact face, black hair, brown eyes, and build).`,
        `Standing straight in a relaxed front-facing studio fitting pose, wearing these exact garments from the attached garment photos: ${descriptions.join("; ")}.`,
        "Full body head to toe including footwear cleanly visible on the floor. Soft diffused studio lighting, seamless warm alabaster studio backdrop (#F4F1EB), COS / Mr Porter lookbook photography, no text.",
      ].join(" "),
    });

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: parts,
      config: {
        responseModalities: ["IMAGE"],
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
