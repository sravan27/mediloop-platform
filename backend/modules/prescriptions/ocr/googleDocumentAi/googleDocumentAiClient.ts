import { encodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";
import { getGoogleDocumentAiAccessToken } from "../googleVision/googleVisionAuth.ts";
import {
  getDocumentAiLocation,
  getDocumentAiProcessorId,
  getGoogleCloudProjectId,
} from "./googleDocumentAiConfig.ts";

export type GoogleDocumentAiTextResult = {
  text: string;
  confidence: number | null;
};

type DocumentAiPage = {
  layout?: {
    confidence?: number;
  };
};

type DocumentAiProcessResponse = {
  document?: {
    text?: string;
    pages?: DocumentAiPage[];
  };
  error?: { message?: string; code?: number };
};

export type GoogleDocumentAiClient = {
  processDocument(
    bytes: Uint8Array,
    mimeType: string,
  ): Promise<GoogleDocumentAiTextResult>;
};

function extractDocumentAiConfidence(
  document: DocumentAiProcessResponse["document"],
): number | null {
  const pages = document?.pages ?? [];
  const confidences = pages
    .map((page) => page.layout?.confidence)
    .filter((value): value is number => typeof value === "number");
  if (confidences.length === 0) return null;
  const total = confidences.reduce((sum, value) => sum + value, 0);
  return total / confidences.length;
}

export function createGoogleDocumentAiClient(deps?: {
  fetchFn?: typeof fetch;
  getAccessToken?: () => Promise<string | null>;
  getProjectId?: () => string | null;
  getProcessorId?: () => string | null;
  getLocation?: () => string;
  apiBaseUrl?: string;
}): GoogleDocumentAiClient {
  const fetchFn = deps?.fetchFn ?? fetch;
  const getAccessToken = deps?.getAccessToken ?? getGoogleDocumentAiAccessToken;
  const getProjectId = deps?.getProjectId ?? getGoogleCloudProjectId;
  const getProcessorId = deps?.getProcessorId ?? getDocumentAiProcessorId;
  const getLocation = deps?.getLocation ?? getDocumentAiLocation;

  return {
    async processDocument(
      bytes: Uint8Array,
      mimeType: string,
    ): Promise<GoogleDocumentAiTextResult> {
      const projectId = getProjectId();
      const processorId = getProcessorId();
      const location = getLocation();
      if (!projectId || !processorId) {
        throw new Error(
          "Google Document AI credentials missing — set GOOGLE_CLOUD_PROJECT and DOCUMENT_AI_PROCESSOR_ID",
        );
      }

      const accessToken = await getAccessToken();
      if (!accessToken) {
        throw new Error(
          "Google Document AI credentials missing — set GOOGLE_APPLICATION_CREDENTIALS",
        );
      }

      const apiBaseUrl = deps?.apiBaseUrl ??
        (Deno.env.get("GOOGLE_DOCUMENT_AI_API_BASE_URL") ?? "").trim();
      const url = apiBaseUrl ||
        `https://${location}-documentai.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/processors/${encodeURIComponent(processorId)}:process`;

      const res = await fetchFn(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          skipHumanReview: true,
          rawDocument: {
            content: encodeBase64(bytes),
            mimeType,
          },
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Google Document AI failed (${res.status}): ${body}`);
      }

      const payload = await res.json() as DocumentAiProcessResponse;
      if (payload.error?.message) {
        throw new Error(`Google Document AI error: ${payload.error.message}`);
      }

      const text = payload.document?.text?.trim() ?? "";
      return {
        text,
        confidence: extractDocumentAiConfidence(payload.document),
      };
    },
  };
}
