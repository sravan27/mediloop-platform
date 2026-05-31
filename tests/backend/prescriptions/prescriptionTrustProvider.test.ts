import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { getPrescriptionTrustProvider } from "../../../backend/modules/prescriptions/trust/prescriptionTrustProviderRegistry.ts";
import {
  hasMockProviderSignature,
  hasQualifiedProviderSignature,
} from "../../../backend/modules/prescriptions/trust/prescriptionTrustAttestationOrchestrator.ts";
import {
  listConfiguredJurisdictionProviders,
  resolvePrescriptionTrustProviderId,
} from "../../../backend/modules/prescriptions/trust/prescriptionTrustJurisdiction.ts";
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

Deno.test("getPrescriptionTrustProvider resolves mock, luxtrust, docaposte aliases", testOpts, () => {
  assertEquals(getPrescriptionTrustProvider("mock").id, "mock");
  assertEquals(getPrescriptionTrustProvider("luxtrust_future").id, "luxtrust");
  assertEquals(getPrescriptionTrustProvider("signaturit").id, "docaposte");
  assertEquals(getPrescriptionTrustProvider("universign").id, "docaposte");
  assertEquals(getPrescriptionTrustProvider("email_link").requiresExternalSigning, false);
  assertEquals(getPrescriptionTrustProvider("luxtrust").requiresExternalSigning, true);
  assertEquals(getPrescriptionTrustProvider("docaposte").requiresExternalSigning, true);
});

Deno.test("mock provider blocks attest without signature", testOpts, async () => {
  const provider = getPrescriptionTrustProvider("mock");
  await assertRejects(
    () => provider.assertCanAttest({ attestation: attestationRow() }),
    Error,
    "mock qualified signature",
  );
});

Deno.test("docaposte provider blocks attest without signature", testOpts, async () => {
  const provider = getPrescriptionTrustProvider("docaposte");
  await assertRejects(
    () => provider.assertCanAttest({ attestation: attestationRow({ provider: "docaposte" }) }),
    Error,
    "Docaposte / Signaturit",
  );
});

Deno.test("docaposte provider initiates attestation in dev sandbox mode", testOpts, async () => {
  const provider = getPrescriptionTrustProvider("docaposte");
  const result = await provider.initiateAttestation({
    attestation: attestationRow({ provider: "docaposte" }),
    patientName: "Patient Test",
    documentCreatedAt: "2026-01-01T00:00:00Z",
    token: "token-1",
    expiresAt: new Date("2026-01-04T00:00:00Z"),
  });
  assertEquals(result.metadata?.integration, "signaturit");
  assertEquals(result.metadata?.sandbox, true);
});

Deno.test("hasQualifiedProviderSignature detects signed metadata", testOpts, () => {
  assertEquals(hasQualifiedProviderSignature(attestationRow()), false);
  assertEquals(hasMockProviderSignature(attestationRow()), false);
  assertEquals(
    hasQualifiedProviderSignature(attestationRow({
      attestationMetadata: {
        providerSignature: {
          status: "signed",
          sessionId: "s-1",
          verificationId: "v-1",
          signedAt: "2026-01-01T00:00:00Z",
          provider: "luxtrust",
          sandbox: true,
        },
      },
    })),
    true,
  );
});

Deno.test("email_link provider allows attest without extra signature", testOpts, async () => {
  const provider = getPrescriptionTrustProvider("email_link");
  await provider.assertCanAttest({ attestation: attestationRow({ provider: "email_link" }) });
});

Deno.test("resolvePrescriptionTrustProviderId uses jurisdiction map", testOpts, () => {
  const previous = Deno.env.get("PRESCRIPTION_TRUST_PROVIDER_JURISDICTIONS");
  const previousDefault = Deno.env.get("PRESCRIPTION_TRUST_PROVIDER");
  try {
    Deno.env.set(
      "PRESCRIPTION_TRUST_PROVIDER_JURISDICTIONS",
      "LU:luxtrust,FR:docaposte",
    );
    Deno.env.set("PRESCRIPTION_TRUST_PROVIDER", "email_link");
    assertEquals(
      resolvePrescriptionTrustProviderId({ jurisdictionCountry: "LU" }),
      "luxtrust",
    );
    assertEquals(
      resolvePrescriptionTrustProviderId({ jurisdictionCountry: "FR" }),
      "docaposte",
    );
    assertEquals(
      resolvePrescriptionTrustProviderId({ jurisdictionCountry: null }),
      "email_link",
    );
    assertEquals(listConfiguredJurisdictionProviders().length, 2);
  } finally {
    if (previous === undefined) {
      Deno.env.delete("PRESCRIPTION_TRUST_PROVIDER_JURISDICTIONS");
    } else {
      Deno.env.set("PRESCRIPTION_TRUST_PROVIDER_JURISDICTIONS", previous);
    }
    if (previousDefault === undefined) {
      Deno.env.delete("PRESCRIPTION_TRUST_PROVIDER");
    } else {
      Deno.env.set("PRESCRIPTION_TRUST_PROVIDER", previousDefault);
    }
  }
});
