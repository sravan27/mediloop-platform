import { r2PresignedGetUrl } from "../../../shared/services/r2StorageService.ts";

export function isImageMimeType(mimeType: string): boolean {
  return mimeType.toLowerCase().startsWith("image/");
}

export function isPdfMimeType(mimeType: string): boolean {
  return mimeType.toLowerCase().includes("pdf");
}

export async function fetchPrescriptionDocumentBytes(
  storageKey: string,
): Promise<Uint8Array | null> {
  try {
    const url = await r2PresignedGetUrl(storageKey, 300);
    const res = await fetch(url);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch (err) {
    console.warn("[prescriptionOcrDocumentFetch] fetch failed:", err);
    return null;
  }
}

export function bytesToUtf8Text(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}
