import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  getLuxTrustOAuthConfig,
  isLuxTrustPrescriptionOAuthReady,
} from "../../../backend/modules/auth/services/luxtrustOAuthConfig.ts";
import { performLuxTrustPrescriptionTrustAuth } from "../../../backend/modules/auth/services/luxtrustSandboxService.ts";
import { getPrescriptionTrustProvider } from "../../../backend/modules/prescriptions/trust/prescriptionTrustProviderRegistry.ts";
import type { PrescriptionDoctorAttestationRow } from "../../../backend/modules/prescriptions/types/prescriptionTrust.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function attestationRow(
  overrides: Partial<PrescriptionDoctorAttestationRow> = {},
): PrescriptionDoctorAttestationRow {
  return {
    id: "att-1",
    prescriptionDocumentId: "doc-1",
    doctorEmailLookupId: "lookup-1",
    doctorEmail: "dr@test.com",
    matchedDoctorId: null,
    token: "token-1",
    status: "pending",
    provider: "luxtrust",
    requestedByPatientId: "patient-1",
    requestedAt: "2026-01-01T00:00:00Z",
    expiresAt: "2026-01-04T00:00:00Z",
    openedAt: null,
    attestedAt: null,
    declinedAt: null,
    externalSessionId: null,
    externalReference: null,
    attestationMetadata: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

Deno.test("luxtrust enrichValidation uses oauth_redirect when production OAuth is ready", testOpts, () => {
  const previousSandbox = Deno.env.get("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX");
  const previousClientId = Deno.env.get("LUXTRUST_CLIENT_ID");
  const previousClientSecret = Deno.env.get("LUXTRUST_CLIENT_SECRET");
  const previousAuthorize = Deno.env.get("LUXTRUST_OAUTH_AUTHORIZE_URL");
  const previousToken = Deno.env.get("LUXTRUST_OAUTH_TOKEN_URL");
  try {
    Deno.env.set("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX", "0");
    Deno.env.set("LUXTRUST_CLIENT_ID", "lux-client");
    Deno.env.set("LUXTRUST_CLIENT_SECRET", "lux-secret");
    Deno.env.set("LUXTRUST_OAUTH_AUTHORIZE_URL", "https://id.example/oauth/authorize");
    Deno.env.set("LUXTRUST_OAUTH_TOKEN_URL", "https://id.example/oauth/token");

    assertEquals(isLuxTrustPrescriptionOAuthReady(), true);
    const flow = getPrescriptionTrustProvider("luxtrust").enrichValidation(
      attestationRow(),
    );
    assertEquals(flow.signingMode, "oauth_redirect");
    assertEquals(flow.signingUrl?.includes("token=token-1"), true);
    assertEquals(flow.signingEndpoint, undefined);
  } finally {
    if (previousSandbox === undefined) Deno.env.delete("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX");
    else Deno.env.set("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX", previousSandbox);
    if (previousClientId === undefined) Deno.env.delete("LUXTRUST_CLIENT_ID");
    else Deno.env.set("LUXTRUST_CLIENT_ID", previousClientId);
    if (previousClientSecret === undefined) Deno.env.delete("LUXTRUST_CLIENT_SECRET");
    else Deno.env.set("LUXTRUST_CLIENT_SECRET", previousClientSecret);
    if (previousAuthorize === undefined) Deno.env.delete("LUXTRUST_OAUTH_AUTHORIZE_URL");
    else Deno.env.set("LUXTRUST_OAUTH_AUTHORIZE_URL", previousAuthorize);
    if (previousToken === undefined) Deno.env.delete("LUXTRUST_OAUTH_TOKEN_URL");
    else Deno.env.set("LUXTRUST_OAUTH_TOKEN_URL", previousToken);
  }
});

Deno.test("luxtrust sandbox sign rejects when production OAuth is configured", testOpts, async () => {
  const previousSandbox = Deno.env.get("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX");
  const previousClientId = Deno.env.get("LUXTRUST_CLIENT_ID");
  const previousClientSecret = Deno.env.get("LUXTRUST_CLIENT_SECRET");
  try {
    Deno.env.set("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX", "0");
    Deno.env.set("LUXTRUST_CLIENT_ID", "lux-client");
    Deno.env.set("LUXTRUST_CLIENT_SECRET", "lux-secret");
    await assertRejects(
      () => performLuxTrustPrescriptionTrustAuth({
        attestationId: "att-1",
        doctorEmail: "dr@test.com",
      }),
      Error,
      "OAuth redirect",
    );
  } finally {
    if (previousSandbox === undefined) Deno.env.delete("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX");
    else Deno.env.set("LUXTRUST_PRESCRIPTION_TRUST_SANDBOX", previousSandbox);
    if (previousClientId === undefined) Deno.env.delete("LUXTRUST_CLIENT_ID");
    else Deno.env.set("LUXTRUST_CLIENT_ID", previousClientId);
    if (previousClientSecret === undefined) Deno.env.delete("LUXTRUST_CLIENT_SECRET");
    else Deno.env.set("LUXTRUST_CLIENT_SECRET", previousClientSecret);
  }
});

Deno.test("getLuxTrustOAuthConfig builds prescription callback redirect URI", testOpts, () => {
  const previousServiceUrl = Deno.env.get("SERVICE_URL");
  Deno.env.set("SERVICE_URL", "http://localhost:8000");
  try {
    const oauth = getLuxTrustOAuthConfig();
    assertEquals(
      oauth.redirectUri,
      "http://localhost:8000/api/oauth/luxtrust/prescription-attestation/callback",
    );
  } finally {
    if (previousServiceUrl === undefined) Deno.env.delete("SERVICE_URL");
    else Deno.env.set("SERVICE_URL", previousServiceUrl);
  }
});
