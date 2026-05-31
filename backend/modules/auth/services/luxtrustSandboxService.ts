import { kvStore } from "../../../shared/services/kvStore.ts";

export type LuxTrustSandboxAuthResult = {
  success: true;
  profile: {
    id: string;
    firstName: string;
    lastName: string;
    professionalId: string;
    certificationLevel: "professional";
    isVerified: true;
  };
  signature: string;
  timestamp: string;
  verificationId: string;
  sessionId: string;
};

function isLuxTrustSandboxEnabled(): boolean {
  const flag = (Deno.env.get("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX") ?? "1")
    .trim()
    .toLowerCase();
  return flag !== "0" && flag !== "false";
}

export function isLuxTrustProductionConfigured(): boolean {
  const clientId = (Deno.env.get("LUXTRUST_CLIENT_ID") ?? "").trim();
  const clientSecret = (Deno.env.get("LUXTRUST_CLIENT_SECRET") ?? "").trim();
  return Boolean(clientId && clientSecret) && !isLuxTrustSandboxEnabled();
}

export async function performLuxTrustSandboxAuth(input?: {
  attestationId?: string;
  doctorEmail?: string;
}): Promise<LuxTrustSandboxAuthResult> {
  if (Deno.env.get("DENO_ENV") !== "test") {
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  const sessionId = crypto.randomUUID();
  const verificationId =
    `VER-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  const luxtrustResponse: LuxTrustSandboxAuthResult = {
    success: true,
    profile: {
      id: `lux-${Date.now()}`,
      firstName: "Dr. Jean",
      lastName: "Luxembourg",
      professionalId: "LUX-DOC-2024-001",
      certificationLevel: "professional",
      isVerified: true,
    },
    signature: `LuxTrust-Signature-${Date.now()}`,
    timestamp: new Date().toISOString(),
    verificationId,
    sessionId,
  };

  await kvStore.setLuxTrustVerification(sessionId, {
    ...luxtrustResponse,
    attestationId: input?.attestationId ?? null,
    doctorEmail: input?.doctorEmail ?? null,
    sandbox: true,
  });

  return luxtrustResponse;
}

export async function performLuxTrustPrescriptionTrustAuth(input: {
  attestationId: string;
  doctorEmail: string;
}): Promise<LuxTrustSandboxAuthResult> {
  if (isLuxTrustProductionConfigured()) {
    console.warn(
      "[luxtrust] Production OAuth is configured but prescription attestation OAuth is not wired yet; using sandbox signature.",
    );
  }
  return await performLuxTrustSandboxAuth(input);
}
