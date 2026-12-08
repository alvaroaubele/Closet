/**
 * Client-side IndexedDB store + Canvas garment layer extractor for the
 * Paper-Doll O(N) Try-On architecture.
 *
 * Each garment is rendered ONCE aligned to the canonical studio base plate
 * (`chukka-0.jpg`), then extracted into a transparent PNG strictly inside its
 * anatomical band so the user's frozen face, neck, hands, and backdrop are
 * NEVER overwritten.
 */

const DB_NAME = "closet_atelier_layers_v1";
const STORE_NAME = "garment_layers";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllCachedLayers(): Promise<Record<string, string>> {
  if (typeof indexedDB === "undefined") return {};
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const out: Record<string, string> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          out[String(cursor.key)] = String(cursor.value);
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  } catch {
    return {};
  }
}

export async function saveCachedLayer(
  garmentId: string,
  pngDataUrl: string
): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(pngDataUrl, garmentId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage quota errors
  }
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const ZONE_BANDS: Record<
  string,
  { yMin: number; yMax: number; xMin: number; xMax: number; maskChannel: 0 | 1 | 2 | -1 }
> = {
  top: { yMin: 0.175, yMax: 0.545, xMin: 0.24, xMax: 0.76, maskChannel: 0 },
  bottom: { yMin: 0.475, yMax: 0.905, xMin: 0.26, xMax: 0.74, maskChannel: 1 },
  footwear: { yMin: 0.845, yMax: 0.985, xMin: 0.28, xMax: 0.72, maskChannel: 2 },
  outerwear: { yMin: 0.165, yMax: 0.67, xMin: 0.21, xMax: 0.79, maskChannel: 0 },
};

/**
 * Extracts a pixel-aligned transparent PNG layer for a single garment by
 * combining:
 *  1. The canonical anatomical zone mask (so the base garment area is always cleanly covered)
 *  2. Pixel color diff vs the canonical base plate inside the zone band (to capture
 *     new silhouettes like sneaker soles, collars, or wider sleeves)
 * while strictly keeping the head/face/neck region (y < 0.175) 100% transparent.
 */
export async function extractGarmentLayerPng(
  basePlateSrc: string,
  baseMaskSrc: string,
  alignedDataUrl: string,
  zone: string
): Promise<string> {
  const [baseImg, maskImg, alignedImg] = await Promise.all([
    loadImg(basePlateSrc),
    loadImg(baseMaskSrc),
    loadImg(alignedDataUrl),
  ]);

  const w = maskImg.naturalWidth || 768;
  const h = maskImg.naturalHeight || 1024;

  const drawData = (img: HTMLImageElement) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };

  const baseData = drawData(baseImg);
  const maskData = drawData(maskImg);
  const alignedData = drawData(alignedImg);

  const band = ZONE_BANDS[zone] ?? ZONE_BANDS.top;
  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext("2d")!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  // Estimate studio backdrop color from top-left of aligned image to avoid copying background pixels
  const bgR = alignedData[10 * 4];
  const bgG = alignedData[10 * 4 + 1];
  const bgB = alignedData[10 * 4 + 2];

  for (let y = 0; y < h; y++) {
    const yn = y / h;
    const inY = yn >= band.yMin && yn <= band.yMax;
    // Soft vertical fade at the top & bottom of the band to prevent harsh horizontal seams
    const edgeFadeTop = Math.min(1, Math.max(0, (yn - band.yMin) / 0.018));
    const edgeFadeBot = Math.min(1, Math.max(0, (band.yMax - yn) / 0.018));
    const bandFade = Math.min(edgeFadeTop, edgeFadeBot);

    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const xn = x / w;

      if (!inY || xn < band.xMin || xn > band.xMax) {
        dst[i + 3] = 0;
        continue;
      }

      const ar = alignedData[i];
      const ag = alignedData[i + 1];
      const ab = alignedData[i + 2];

      const br = baseData[i];
      const bg = baseData[i + 1];
      const bb = baseData[i + 2];

      const baseMaskAlpha =
        band.maskChannel >= 0 ? maskData[i + band.maskChannel] : 0;

      // Color diff vs canonical base plate
      const diff = Math.abs(ar - br) + Math.abs(ag - bg) + Math.abs(ab - bb);
      // Distance from studio backdrop
      const distFromBg = Math.abs(ar - bgR) + Math.abs(ag - bgG) + Math.abs(ab - bgB);

      let alpha = baseMaskAlpha;
      if (diff > 48 && distFromBg > 32) {
        const diffAlpha = Math.min(255, Math.round(((diff - 40) / 55) * 255));
        alpha = Math.max(alpha, diffAlpha);
      }

      // Apply soft vertical band fade
      alpha = Math.round(alpha * bandFade);

      dst[i] = ar;
      dst[i + 1] = ag;
      dst[i + 2] = ab;
      dst[i + 3] = alpha;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas.toDataURL("image/png");
}
