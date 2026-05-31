import { kvStore } from "../../../shared/services/kvStore.ts";

export type DocaposteSignaturitSandboxAuthResult = {
  success: true;
  provider: "docaposte";
  integration: "signaturit";
  profile: {
    id: string;
    firstName: string;
    lastName: string;
    rpps: string;
    professionalId: string;
    certificationLevel: "professional";
    isVerified: true;
  };
  signature: string;
  timestamp: string;
  verificationId: string;
  sessionId: string;
};

function isDocaposteSandboxEnabled(): boolean {
  const flag = (Deno.env.get("DOCAPOSTE_SIGNATURIT_SANDBOX") ?? "1").trim()
    .toLowerCase();
  return flag !== "0" && flag !== "false";
}

export function isDocaposteSignaturitProductionConfigured(): boolean {
  const apiKey = (Deno.env.get("SIGNATURIT_API_KEY") ??
    Deno.env.get("DOCAPOSTE_SIGNATURIT_API_KEY") ?? "").trim();
  return Boolean(apiKey) && !isDocaposteSandboxEnabled();
}

export async function performDocaposteSignaturitSandboxAuth(input?: {
  attestationId?: string;
  doctorEmail?: string;
  rpps?: string | null;
}): Promise<DocaposteSignaturitSandboxAuthResult> {
  if (Deno.env.get("DENO_ENV") !== "test") {
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  const sessionId = crypto.randomUUID();
  const verificationId =
    `SIG-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const rpps = (input?.rpps ?? "").trim() || "10001234567";

  const response: DocaposteSignaturitSandboxAuthResult = {
    success: true,
    provider: "docaposte",
    integration: "signaturit",
    profile: {
      id: `fr-${Date.now()}`,
      firstName: "Dr. Marie",
      lastName: "France",
      rpps,
      professionalId: `RPPS-${rpps}`,
      certificationLevel: "professional",
      isVerified: true,
    },
    signature: `Signaturit-Signature-${Date.now()}`,
    timestamp: new Date().toISOString(),
    verificationId,
    sessionId,
  };

  await kvStore.setDocaposteSignaturitVerification(sessionId, {
    ...response,
    attestationId: input?.attestationId ?? null,
    doctorEmail: input?.doctorEmail ?? null,
    sandbox: true,
    note:
      "Dev sandbox only — not a CPAM ordonnance sécurisée submission.",
  });

  return response;
}

export async function performDocapostePrescriptionTrustAuth(input: {
  attestationId: string;
  doctorEmail: string;
  rpps?: string | null;
}): Promise<DocaposteSignaturitSandboxAuthResult> {
  if (isDocaposteSignaturitProductionConfigured()) {
    console.warn(
      "[docaposte/signaturit] Production API key is set but prescription attestation Signaturit flow is not wired yet; using sandbox signature.",
    );
  }
  return await performDocaposteSignaturitSandboxAuth(input);
}
