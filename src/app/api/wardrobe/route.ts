import { NextRequest, NextResponse } from "next/server";
import { GarmentSchema } from "@/lib/schema";
import { addGarment, getWardrobe, saveWardrobe } from "@/lib/storage";

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const garment = GarmentSchema.parse({
      ...payload,
      id: payload.id || `g-${Date.now().toString().slice(-5)}`,
    });
    const updated = await addGarment(garment);
    return NextResponse.json(updated, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid garment payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { id, ...updates } = await request.json();
    if (!id) {
      return NextResponse.json({ error: "Missing garment id" }, { status: 400 });
    }
    const wardrobe = await getWardrobe();
    const nextGarments = wardrobe.garments.map((g) =>
      g.id === id ? GarmentSchema.parse({ ...g, ...updates }) : g
    );
    const saved = await saveWardrobe({
      ...wardrobe,
      meta: { ...wardrobe.meta, lastUpdated: new Date().toISOString().slice(0, 10) },
      garments: nextGarments,
    });
    return NextResponse.json(saved);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update garment";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing garment id" }, { status: 400 });
    }
    const wardrobe = await getWardrobe();
    const saved = await saveWardrobe({
      ...wardrobe,
      meta: { ...wardrobe.meta, lastUpdated: new Date().toISOString().slice(0, 10) },
      garments: wardrobe.garments.filter((g) => g.id !== id),
    });
    return NextResponse.json(saved);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete garment";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
