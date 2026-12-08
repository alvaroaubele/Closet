import type { Metadata } from "next";
import {
  getBodyProfile,
  getDollLayers,
  getStyleProfile,
  getWardrobe,
} from "@/lib/storage";
import { AtelierParallaxExperience } from "@/components/AtelierParallaxExperience";

export const metadata: Metadata = {
  title: "Closet Atelier · Experiencia 2.5D 4K",
  description:
    "Recorrido editorial 2.5D en 4K con transparencia RGBA nativa, arquitectura de 3 capas y probador modular de tu armario real.",
};

export default async function AtelierPage() {
  const [wardrobe, style, body, dollLayers] = await Promise.all([
    getWardrobe(),
    getStyleProfile(),
    getBodyProfile(),
    getDollLayers(),
  ]);

  return (
    <AtelierParallaxExperience
      garments={wardrobe.garments}
      style={style}
      body={body}
      dollLayers={dollLayers}
    />
  );
}
