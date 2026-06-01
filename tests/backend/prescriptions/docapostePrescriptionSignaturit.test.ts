import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createDocaposteSignaturitClient } from "../../../backend/modules/auth/services/docaposteSignaturitClient.ts";
import {
  getDocaposteSignaturitConfig,
  isDocapostePrescriptionSignaturitReady,
} from "../../../backend/modules/auth/services/docaposteSignaturitConfig.ts";
import { performDocapostePrescriptionTrustAuth } from "../../../backend/modules/auth/services/docaposteSignaturitSandboxService.ts";
import { getPrescriptionTrustProvider } from "../../../backend/modules/prescriptions/trust/prescriptionTrustProviderRegistry.ts";
import type { PrescriptionDoctorAttestationRow } from "../../../backend/modules/prescriptions/types/prescriptionTrust.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function attestationRow(
  overrides: Partial<PrescriptionDoctorAttestationRow> = {},
): PrescriptionDoctorAttestationRow {
  return {
    id: "att-fr-1",
    prescriptionDocumentId: "doc-1",
    doctorEmailLookupId: "lookup-1",
    doctorEmail: "dr.france@test.fr",
    matchedDoctorId: null,
    token: "token-fr-1",
    status: "pending",
    provider: "docaposte",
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

Deno.test("createDocaposteSignaturitClient parses sign URL from Signaturit response", testOpts, async () => {
  const client = createDocaposteSignaturitClient({
    getConfig: () => ({
      apiBaseUrl: "https://api.sandbox.signaturit.com/v3",
      apiKey: "test-key",
      webhookUrl: "http://localhost:8000/api/docaposte/signaturit/webhook",
    }),
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          id: "sig-req-123",
          url: "https://sign.example/sign/abc",
        }),
        { status: 200 },
      ),
  });

  const result = await client.createUrlSignatureRequest({
    doctorEmail: "dr.france@test.fr",
    doctorName: "Dr France",
    attestationToken: "token-fr-1",
    attestationId: "att-fr-1",
    callbackUrl: "http://localhost:3000/prescription-attest?token=token-fr-1",
    attestationText: "Attestation text",
  });

  assertEquals(result.signatureRequestId, "sig-req-123");
  assertEquals(result.signUrl, "https://sign.example/sign/abc");
});

Deno.test("docaposte enrichValidation uses redirect signing when production Signaturit is ready", testOpts, () => {
  const previousSandbox = Deno.env.get("DOCAPOSTE_SIGNATURIT_SANDBOX");
  const previousKey = Deno.env.get("SIGNATURIT_API_KEY");
  try {
    Deno.env.set("DOCAPOSTE_SIGNATURIT_SANDBOX", "0");
    Deno.env.set("SIGNATURIT_API_KEY", "sig-test-key");
    assertEquals(isDocapostePrescriptionSignaturitReady(), true);
    const flow = getPrescriptionTrustProvider("docaposte").enrichValidation(
      attestationRow(),
    );
    assertEquals(flow.signingMode, "oauth_redirect");
    assertEquals(flow.signingUrl?.includes("token-fr-1"), true);
  } finally {
    if (previousSandbox === undefined) Deno.env.delete("DOCAPOSTE_SIGNATURIT_SANDBOX");
    else Deno.env.set("DOCAPOSTE_SIGNATURIT_SANDBOX", previousSandbox);
    if (previousKey === undefined) Deno.env.delete("SIGNATURIT_API_KEY");
    else Deno.env.set("SIGNATURIT_API_KEY", previousKey);
  }
});

Deno.test("docaposte sandbox sign rejects when production Signaturit is configured", testOpts, async () => {
  const previousSandbox = Deno.env.get("DOCAPOSTE_SIGNATURIT_SANDBOX");
  const previousKey = Deno.env.get("SIGNATURIT_API_KEY");
  try {
    Deno.env.set("DOCAPOSTE_SIGNATURIT_SANDBOX", "0");
    Deno.env.set("SIGNATURIT_API_KEY", "sig-test-key");
    await assertRejects(
      () => performDocapostePrescriptionTrustAuth({
        attestationId: "att-fr-1",
        doctorEmail: "dr.france@test.fr",
      }),
      Error,
      "redirect signing",
    );
  } finally {
    if (previousSandbox === undefined) Deno.env.delete("DOCAPOSTE_SIGNATURIT_SANDBOX");
    else Deno.env.set("DOCAPOSTE_SIGNATURIT_SANDBOX", previousSandbox);
    if (previousKey === undefined) Deno.env.delete("SIGNATURIT_API_KEY");
    else Deno.env.set("SIGNATURIT_API_KEY", previousKey);
  }
});

Deno.test("getDocaposteSignaturitConfig exposes webhook URL", testOpts, () => {
  const previous = Deno.env.get("SERVICE_URL");
  Deno.env.set("SERVICE_URL", "http://localhost:8000");
  try {
    const cfg = getDocaposteSignaturitConfig();
    assertEquals(cfg.webhookUrl, "http://localhost:8000/api/docaposte/signaturit/webhook");
  } finally {
    if (previous === undefined) Deno.env.delete("SERVICE_URL");
    else Deno.env.set("SERVICE_URL", previous);
  }
});
