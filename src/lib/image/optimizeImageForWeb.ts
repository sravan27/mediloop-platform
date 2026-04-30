/**
 * Client-side resize + JPEG/WebP encode for uploads (no extra npm deps).
 * Targets a max file size (e.g. storage tiers or strict logo limits).
 */

const DEFAULT_MAX_SIDE = 1600;
const DEFAULT_MAX_BYTES = 700 * 1024;
const DEFAULT_MIN_MAX_SIDE = 200;
const DEFAULT_MIN_QUALITY = 0.28;

/** Target under ~150 KiB for doctor practice logo / sidebar cabinet uploads */
export const DOCTOR_LOGO_UPLOAD_MAX_BYTES = 145 * 1024;

function canvasSupportsWebp(): boolean {
  try {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    return c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image"));
    };
    img.src = url;
  });
}

function drawToBlob(
  img: HTMLImageElement,
  maxSide: number,
  mimeType: "image/jpeg" | "image/webp",
  quality: number,
): Promise<Blob> {
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Canvas 2D not available"));
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode image"));
      },
      mimeType,
      quality,
    );
  });
}

export type OptimizeImageForWebOptions = {
  /** Longest edge in pixels (before encode). */
  maxSide?: number;
  /** Try to stay under this byte size (iterates quality / scale). */
  maxBytes?: number;
  mimeType?: "image/jpeg" | "image/webp";
  /** Stop shrinking dimensions below this longest-edge cap. */
  minMaxSide?: number;
  /** Stop lowering JPEG/WebP quality below this (0–1). */
  minQuality?: number;
};

export const DOCTOR_LOGO_OPTIMIZE_OPTIONS: OptimizeImageForWebOptions = {
  maxBytes: DOCTOR_LOGO_UPLOAD_MAX_BYTES,
  maxSide: 1400,
  minMaxSide: 480,
  minQuality: 0.38,
};

/**
 * Returns a new `File` (WebP when supported, else JPEG) resized for web upload.
 */
export async function optimizeImageForWeb(
  file: File,
  options?: OptimizeImageForWebOptions,
): Promise<File> {
  const maxSideStart = options?.maxSide ?? DEFAULT_MAX_SIDE;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const minMaxSide = options?.minMaxSide ?? DEFAULT_MIN_MAX_SIDE;
  const minQuality = options?.minQuality ?? DEFAULT_MIN_QUALITY;
  const minQ = Math.max(0.22, minQuality);
  const mimeType =
    options?.mimeType ??
    (canvasSupportsWebp() ? "image/webp" : "image/jpeg");

  const img = await loadImageFromFile(file);
  let maxSide = maxSideStart;
  let quality = mimeType === "image/webp" ? 0.82 : 0.88;
  let blob = await drawToBlob(img, maxSide, mimeType, quality);

  while (blob.size > maxBytes && quality > minQ + 0.04) {
    quality -= 0.05;
    blob = await drawToBlob(img, maxSide, mimeType, quality);
  }

  while (blob.size > maxBytes && maxSide > minMaxSide + 40) {
    maxSide = Math.floor(maxSide * 0.82);
    blob = await drawToBlob(img, maxSide, mimeType, quality);
  }

  while (blob.size > maxBytes && quality > minQ) {
    quality -= 0.04;
    blob = await drawToBlob(img, maxSide, mimeType, quality);
  }

  while (blob.size > maxBytes && maxSide > minMaxSide) {
    maxSide = Math.max(minMaxSide, Math.floor(maxSide * 0.78));
    blob = await drawToBlob(img, maxSide, mimeType, quality);
  }

  while (blob.size > maxBytes && quality > minQ - 0.02) {
    quality = Math.max(minQ - 0.02, quality - 0.03);
    blob = await drawToBlob(img, maxSide, mimeType, quality);
  }

  if (blob.size > maxBytes) {
    maxSide = Math.max(96, minMaxSide);
    quality = Math.max(0.2, minQ - 0.06);
    blob = await drawToBlob(img, maxSide, mimeType, quality);
  }
  if (blob.size > maxBytes) {
    throw new Error(
      `Image is still ${Math.ceil(blob.size / 1024)} KiB after compression (limit ${Math.ceil(maxBytes / 1024)} KiB). Try a simpler graphic.`,
    );
  }

  const ext = mimeType === "image/webp" ? "webp" : "jpg";
  return new File([blob], `upload.${ext}`, { type: mimeType });
}
