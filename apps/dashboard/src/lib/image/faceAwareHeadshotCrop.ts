/**
 * Square headshot crop using BlazeFace (TensorFlow.js) — lazy-loaded on first use.
 * Centers the crop on the detected face with padding; nudges upward slightly so
 * the face sits a bit lower in a circular avatar (more room above the hair).
 */

export type FaceAwareCropOptions = {
  /** Output width/height (square). */
  outputSize?: number;
  jpegQuality?: number;
};

let modelPromise: Promise<import("@tensorflow-models/blazeface").BlazeFaceModel> | null =
  null;

async function loadBlazeFace() {
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import("@tensorflow/tfjs");
      const blazeface = await import("@tensorflow-models/blazeface");
      await tf.ready();
      try {
        await tf.setBackend("webgl");
      } catch {
        await tf.setBackend("cpu");
      }
      return blazeface.load({
        maxFaces: 3,
        scoreThreshold: 0.55,
      });
    })();
  }
  return modelPromise;
}

function asPixelBox(
  iw: number,
  ih: number,
  topLeft: [number, number],
  bottomRight: [number, number],
): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Math.min(topLeft[0], bottomRight[0]);
  let y0 = Math.min(topLeft[1], bottomRight[1]);
  let x1 = Math.max(topLeft[0], bottomRight[0]);
  let y1 = Math.max(topLeft[1], bottomRight[1]);
  // Heuristic: normalized 0–1 coordinates from a small model input
  if (x1 <= 2 && y1 <= 2 && iw > 4 && ih > 4) {
    x0 *= iw;
    x1 *= iw;
    y0 *= ih;
    y1 *= ih;
  }
  return { x0, y0, x1, y1 };
}

function centerSquareCrop(
  img: HTMLImageElement,
  outputSize: number,
  quality: number,
): Promise<Blob> {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.min(iw, ih);
  const sx = (iw - s) / 2;
  const sy = (ih - s) / 2;
  return drawSquare(img, sx, sy, s, outputSize, quality);
}

function drawSquare(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  s: number,
  outputSize: number,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Promise.reject(new Error("Canvas 2D not available"));
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, s, s, 0, 0, outputSize, outputSize);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode JPEG"));
      },
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Returns a square JPEG blob suited for circular avatars (face-centered when detected).
 */
export async function faceAwareHeadshotCrop(
  img: HTMLImageElement,
  options?: FaceAwareCropOptions,
): Promise<Blob> {
  const outputSize = options?.outputSize ?? 512;
  const quality = options?.jpegQuality ?? 0.88;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (iw < 2 || ih < 2) {
    return centerSquareCrop(img, outputSize, quality);
  }

  try {
    const model = await loadBlazeFace();
    const faces = await model.estimateFaces(img, false, false, true);
    if (!faces.length) {
      return centerSquareCrop(img, outputSize, quality);
    }

    let best = faces[0];
    let bestArea = 0;
    for (const f of faces) {
      const tl = f.topLeft as [number, number];
      const br = f.bottomRight as [number, number];
      const { x0, y0, x1, y1 } = asPixelBox(iw, ih, tl, br);
      const area = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
      if (area > bestArea) {
        bestArea = area;
        best = f;
      }
    }

    const tl = best.topLeft as [number, number];
    const br = best.bottomRight as [number, number];
    const { x0, y0, x1, y1 } = asPixelBox(iw, ih, tl, br);
    const fw = Math.max(8, x1 - x0);
    const fh = Math.max(8, y1 - y0);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const pad = Math.max(fw, fh) * 0.45;
    let s = Math.min(Math.max(fw, fh) + 2 * pad, iw, ih);
    // Slightly bias crop upward in image space → more forehead/hair in frame → face sits lower in circle
    const nudgeY = Math.min(fh * 0.14, s * 0.08);
    const cropCy = cy - nudgeY;
    let sx = cx - s / 2;
    let sy = cropCy - s / 2;

    sx = Math.max(0, Math.min(sx, iw - s));
    sy = Math.max(0, Math.min(sy, ih - s));
    if (sx + s > iw) sx = iw - s;
    if (sy + s > ih) sy = ih - s;

    return drawSquare(img, sx, sy, s, outputSize, quality);
  } catch (e) {
    console.warn("[faceAwareHeadshotCrop] falling back to center crop:", e);
    return centerSquareCrop(img, outputSize, quality);
  }
}
