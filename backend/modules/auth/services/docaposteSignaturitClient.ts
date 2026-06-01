import { getDocaposteSignaturitConfig } from "./docaposteSignaturitConfig.ts";

export type SignaturitCreateSignatureInput = {
  doctorEmail: string;
  doctorName: string;
  attestationToken: string;
  attestationId: string;
  callbackUrl: string;
  attestationText: string;
};

export type SignaturitCreateSignatureResult = {
  signatureRequestId: string;
  signUrl: string;
};

type SignaturitCreateResponse = {
  id?: string;
  url?: string;
  sign_url?: string;
  documents?: Array<{ id?: string; signers?: Array<{ url?: string }> }>;
};

export type DocaposteSignaturitClient = {
  createUrlSignatureRequest(
    input: SignaturitCreateSignatureInput,
  ): Promise<SignaturitCreateSignatureResult>;
};

function extractSignUrl(payload: SignaturitCreateResponse): string | null {
  if (payload.url?.trim()) return payload.url.trim();
  if (payload.sign_url?.trim()) return payload.sign_url.trim();
  const nested = payload.documents?.[0]?.signers?.[0]?.url?.trim();
  return nested ?? null;
}

export function createDocaposteSignaturitClient(deps?: {
  fetchFn?: typeof fetch;
  getConfig?: () => ReturnType<typeof getDocaposteSignaturitConfig>;
}): DocaposteSignaturitClient {
  const fetchFn = deps?.fetchFn ?? fetch;
  const getConfig = deps?.getConfig ?? getDocaposteSignaturitConfig;

  return {
    async createUrlSignatureRequest(
      input: SignaturitCreateSignatureInput,
    ): Promise<SignaturitCreateSignatureResult> {
      const { apiBaseUrl, apiKey, webhookUrl } = getConfig();
      const form = new FormData();
      form.append("recipients[0][email]", input.doctorEmail);
      form.append("recipients[0][name]", input.doctorName);
      form.append(
        "files[]",
        new Blob([input.attestationText], { type: "text/plain" }),
        "mediloop-prescription-attestation.txt",
      );
      form.append("delivery_type", "url");
      form.append("subject", "Mediloop — attestation ordonnance papier");
      form.append(
        "body",
        "Veuillez signer pour confirmer votre identité de prescripteur avant l'attestation Mediloop.",
      );
      form.append("callback_url", input.callbackUrl);
      form.append("events_url", webhookUrl);
      form.append("data[attestation_token]", input.attestationToken);
      form.append("data[attestation_id]", input.attestationId);

      const res = await fetchFn(`${apiBaseUrl}/signatures.json`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });

      const payload = await res.json() as SignaturitCreateResponse & {
        error?: string;
        message?: string;
      };

      if (!res.ok) {
        throw new Error(
          payload.error ?? payload.message ??
            `Signaturit API failed (${res.status})`,
        );
      }

      const signatureRequestId = payload.id?.trim();
      const signUrl = extractSignUrl(payload);
      if (!signatureRequestId || !signUrl) {
        throw new Error("Signaturit API returned no signature id or sign URL");
      }

      return { signatureRequestId, signUrl };
    },
  };
}
