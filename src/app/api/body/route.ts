import { NextRequest, NextResponse } from "next/server";
import { saveBodyProfile } from "@/lib/storage";

export async function PUT(request: NextRequest) {
  try {
    const payload = await request.json();
    const saved = await saveBodyProfile(payload);
    return NextResponse.json(saved);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid body profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
