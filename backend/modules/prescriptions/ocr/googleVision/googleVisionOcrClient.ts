import { encodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";
import {
  getGoogleVisionAccessToken,
  getGoogleVisionApiKey,
} from "./googleVisionAuth.ts";

export type GoogleVisionFeatureType =
  | "DOCUMENT_TEXT_DETECTION"
  | "TEXT_DETECTION";

export type GoogleVisionTextDetectionResult = {
  text: string;
  confidence: number | null;
  featureType: GoogleVisionFeatureType;
};

type VisionAnnotateResponseItem = {
  fullTextAnnotation?: {
    text?: string;
    pages?: Array<{ confidence?: number }>;
  };
  textAnnotations?: Array<{ description?: string }>;
  error?: { message?: string };
};

type VisionAnnotateResponse = {
  responses?: VisionAnnotateResponseItem[];
};

export type GoogleVisionOcrClient = {
  detectText(
    bytes: Uint8Array,
    featureType?: GoogleVisionFeatureType,
  ): Promise<GoogleVisionTextDetectionResult>;
};

function extractConfidence(response: VisionAnnotateResponseItem | undefined): number | null {
  const pageConfidence = response?.fullTextAnnotation?.pages?.[0]?.confidence;
  if (typeof pageConfidence === "number") return pageConfidence;
  return null;
}

function extractText(response: VisionAnnotateResponseItem | undefined): string {
  const documentText = response?.fullTextAnnotation?.text?.trim();
  if (documentText) return documentText;
  const fallback = response?.textAnnotations?.[0]?.description?.trim();
  return fallback ?? "";
}

export function createGoogleVisionOcrClient(deps?: {
  fetchFn?: typeof fetch;
  getAccessToken?: () => Promise<string | null>;
  getApiKey?: () => string | null;
  apiBaseUrl?: string;
}): GoogleVisionOcrClient {
  const fetchFn = deps?.fetchFn ?? fetch;
  const getAccessToken = deps?.getAccessToken ?? getGoogleVisionAccessToken;
  const getApiKey = deps?.getApiKey ?? getGoogleVisionApiKey;
  const apiBaseUrl = deps?.apiBaseUrl ??
    (Deno.env.get("GOOGLE_VISION_API_BASE_URL") ??
      "https://vision.googleapis.com/v1/images:annotate").trim();

  return {
    async detectText(
      bytes: Uint8Array,
      featureType: GoogleVisionFeatureType = "DOCUMENT_TEXT_DETECTION",
    ): Promise<GoogleVisionTextDetectionResult> {
      const apiKey = getApiKey();
      const accessToken = apiKey ? null : await getAccessToken();
      if (!apiKey && !accessToken) {
        throw new Error(
          "Google Vision credentials missing — set GOOGLE_VISION_API_KEY or GOOGLE_APPLICATION_CREDENTIALS",
        );
      }

      const url = apiKey
        ? `${apiBaseUrl}?key=${encodeURIComponent(apiKey)}`
        : apiBaseUrl;

      const res = await fetchFn(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          requests: [{
            image: { content: encodeBase64(bytes) },
            imageContext: {
              languageHints: [(Deno.env.get("PRESCRIPTION_OCR_LOCALE") ?? "fr").trim()],
            },
            features: [{ type: featureType }],
          }],
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Google Vision API failed (${res.status}): ${body}`);
      }

      const payload = await res.json() as VisionAnnotateResponse;
      const response = payload.responses?.[0];
      if (response?.error?.message) {
        throw new Error(`Google Vision API error: ${response.error.message}`);
      }

      return {
        text: extractText(response),
        confidence: extractConfidence(response),
        featureType,
      };
    },
  };
}
