import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { getPrescriptionTrustProvider } from "../../../backend/modules/prescriptions/trust/prescriptionTrustProviderRegistry.ts";
import { hasMockProviderSignature } from "../../../backend/modules/prescriptions/trust/prescriptionTrustAttestationOrchestrator.ts";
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
    provider: "mock",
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

Deno.test("getPrescriptionTrustProvider resolves mock and luxtrust", testOpts, () => {
  assertEquals(getPrescriptionTrustProvider("mock").id, "mock");
  assertEquals(getPrescriptionTrustProvider("luxtrust_future").id, "luxtrust");
  assertEquals(getPrescriptionTrustProvider("email_link").requiresExternalSigning, false);
  assertEquals(getPrescriptionTrustProvider("mock").requiresExternalSigning, true);
});

Deno.test("mock provider blocks attest without signature", testOpts, async () => {
  const provider = getPrescriptionTrustProvider("mock");
  await assertRejects(
    () => provider.assertCanAttest({ attestation: attestationRow() }),
    Error,
    "mock qualified signature",
  );
});

Deno.test("hasMockProviderSignature detects signed metadata", testOpts, () => {
  assertEquals(hasMockProviderSignature(attestationRow()), false);
  assertEquals(
    hasMockProviderSignature(attestationRow({
      attestationMetadata: {
        providerSignature: { status: "signed", sessionId: "s-1" },
      },
    })),
    true,
  );
});

Deno.test("email_link provider allows attest without extra signature", testOpts, async () => {
  const provider = getPrescriptionTrustProvider("email_link");
  await provider.assertCanAttest({ attestation: attestationRow({ provider: "email_link" }) });
});
