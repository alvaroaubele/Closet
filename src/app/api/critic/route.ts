import { NextRequest, NextResponse } from "next/server";
import { critiqueCandidateWithGemini } from "@/lib/gemini";
import { getBodyProfile, getStyleProfile, getWardrobe } from "@/lib/storage";
import type { ShoppingCandidateInput } from "@/lib/schema";

export async function POST(request: NextRequest) {
  try {
    const candidate = (await request.json()) as ShoppingCandidateInput;
    const [wardrobe, style, body] = await Promise.all([
      getWardrobe(),
      getStyleProfile(),
      getBodyProfile(),
    ]);

    const result = await critiqueCandidateWithGemini(
      candidate,
      wardrobe.garments,
      style,
      body
    );

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Critique failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
