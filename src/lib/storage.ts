import { promises as fs } from "fs";
import path from "path";
import {
  BodyProfileSchema,
  StyleProfileSchema,
  WardrobeFileSchema,
  type BodyProfile,
  type Garment,
  type StyleProfile,
  type WardrobeFile,
} from "./schema";

const DATA_DIR = path.join(process.cwd(), "data");

async function readJson<T>(filename: string): Promise<T> {
  const filePath = path.join(DATA_DIR, filename);
  const raw = await fs.readFile(filePath, "utf-8");
  return JSON.parse(raw) as T;
}

async function writeJson(filename: string, data: unknown): Promise<void> {
  if (process.env.VERCEL === "1") {
    // Vercel serverless filesystem is read-only; client hybrid store persists mutations in browser
    return;
  }
  const filePath = path.join(DATA_DIR, filename);
  try {
    await fs.writeFile(filePath, JSON.stringify(data, null, 2) + "\n", "utf-8");
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "EROFS" && code !== "EACCES") {
      throw err;
    }
  }
}

export async function getWardrobe(): Promise<WardrobeFile> {
  const data = await readJson<unknown>("wardrobe.json");
  return WardrobeFileSchema.parse(data);
}

export async function saveWardrobe(wardrobe: WardrobeFile): Promise<WardrobeFile> {
  const parsed = WardrobeFileSchema.parse(wardrobe);
  await writeJson("wardrobe.json", parsed);
  return parsed;
}

export async function addGarment(garment: Garment): Promise<WardrobeFile> {
  const wardrobe = await getWardrobe();
  const next: WardrobeFile = {
    meta: {
      ...wardrobe.meta,
      lastUpdated: new Date().toISOString().slice(0, 10),
    },
    garments: [garment, ...wardrobe.garments],
  };
  return saveWardrobe(next);
}

export async function getStyleProfile(): Promise<StyleProfile> {
  const data = await readJson<unknown>("style-profile.json");
  return StyleProfileSchema.parse(data);
}

export async function saveStyleProfile(profile: StyleProfile): Promise<StyleProfile> {
  const parsed = StyleProfileSchema.parse(profile);
  await writeJson("style-profile.json", parsed);
  return parsed;
}

export async function getBodyProfile(): Promise<BodyProfile> {
  const data = await readJson<unknown>("body-profile.json");
  return BodyProfileSchema.parse(data);
}

export async function saveBodyProfile(profile: BodyProfile): Promise<BodyProfile> {
  const parsed = BodyProfileSchema.parse(profile);
  await writeJson("body-profile.json", parsed);
  return parsed;
}

export interface DriveConfig {
  rootFolderId: string;
  folders: {
    inbox: string;
    catalog: string;
    tryonAvatar: string;
    shoppingCandidates: string;
  };
  calibratedAvatarFileId: string;
  lastSyncedAt: string | null;
}

export async function getDriveConfig(): Promise<DriveConfig> {
  return readJson<DriveConfig>("drive-config.json");
}

export interface TryOnAngle {
  deg: number;
  label: string;
  imagePath: string;
}

export interface TryOnLook {
  id: string;
  title: string;
  garmentIds: string[];
  imagePath: string;
  angles?: TryOnAngle[];
  occasion: string;
  season: string;
  notes: string;
}

export async function getTryOnLooks(): Promise<TryOnLook[]> {
  try {
    return await readJson<TryOnLook[]>("tryon-looks.json");
  } catch {
    return [];
  }
}

export interface DollLayersManifest {
  top: Record<string, string>;
  mid: Record<string, string>;
  outer: Record<string, string>;
  bottom: Record<string, string>;
  shoe: Record<string, string>;
}

export async function getDollLayers(): Promise<DollLayersManifest> {
  try {
    const data = await readJson<Partial<DollLayersManifest>>("doll-layers.json");
    return {
      top: data.top ?? {},
      mid: data.mid ?? {},
      outer: data.outer ?? {},
      bottom: data.bottom ?? {},
      shoe: data.shoe ?? {},
    };
  } catch {
    return { top: {}, mid: {}, outer: {}, bottom: {}, shoe: {} };
  }
}

