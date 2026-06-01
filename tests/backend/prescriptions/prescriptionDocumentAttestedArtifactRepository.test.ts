import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import { prescriptionDocumentAttestedArtifactRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDocumentAttestedArtifactRepository.ts";
import type { AttestedUploadSnapshotV1 } from "../../../backend/modules/prescriptions/types/attestedUploadArtifact.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const SNAPSHOT: AttestedUploadSnapshotV1 = {
  schemaVersion: 1,
  documentId: "doc-1",
  attestationId: "att-1",
  attestedAt: "2026-06-01T12:00:00.000Z",
  patient: { displayName: "Patient Test" },
  prescriber: {
    displayName: "Dr Test",
    email: "dr@test.com",
    professionalId: null,
    professionalIdType: null,
  },
  trust: {
    provider: "email_link",
    signingLevel: "email_confirmation",
    providerVerificationId: null,
    providerSignedAt: null,
  },
  originalDocument: {
    sha256: "abc123",
    mimeType: "application/pdf",
  },
  documentVerification: {
    uploadReference: "UP-DOC1",
    verificationReference: "ref-1",
    verificationPath: "/api/prescriptions/upload-document-verify/ref-1",
    qrPayloadVersion: 1,
    barcodePayloadVersion: 1,
    prescriptionBarcodePayload: null,
    professionalIdBarcodePayload: null,
  },
};

function withStubbedQuery(
  handler: (sql: string, params?: unknown[]) => unknown,
  fn: () => Promise<void> | void,
) {
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as { query: typeof original }).query = (
    sql: string,
    params?: unknown[],
  ) => Promise.resolve(handler(sql, params) as never);
  try {
    return fn();
  } finally {
    (postgresService as unknown as { query: typeof original }).query = original;
  }
}

function sampleDbRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "artifact-1",
    prescription_document_id: "doc-1",
    attestation_id: "att-1",
    content_source: "attestation_metadata_only",
    snapshot_json: SNAPSHOT,
    snapshot_hash: "hash-1",
    verification_reference: "ref-1",
    verification_path: "/api/prescriptions/upload-document-verify/ref-1",
    rendered_pdf_r2_key: null,
    status: "active",
    created_at: "2026-06-01T12:00:00.000Z",
    ...overrides,
  };
}

Deno.test("getActiveByDocumentId maps active artifact row", testOpts, async () => {
  await withStubbedQuery((sql) => {
    if (sql.includes("status = 'active'") && sql.includes("prescription_document_attested_artifacts")) {
      return { rows: [sampleDbRow()] };
    }
    return { rows: [] };
  }, async () => {
    const row = await prescriptionDocumentAttestedArtifactRepository.getActiveByDocumentId(
      "doc-1",
    );
    assertEquals(row?.id, "artifact-1");
    assertEquals(row?.contentSource, "attestation_metadata_only");
    assertEquals(row?.snapshotJson.schemaVersion, 1);
  });
});

Deno.test("insertArtifact serializes snapshot JSON", testOpts, async () => {
  let capturedParams: unknown[] | undefined;
  await withStubbedQuery((sql, params) => {
    if (sql.includes("INSERT INTO public.prescription_document_attested_artifacts")) {
      capturedParams = params;
      return { rows: [sampleDbRow({ id: "artifact-2" })] };
    }
    return { rows: [] };
  }, async () => {
    const row = await prescriptionDocumentAttestedArtifactRepository.insertArtifact({
      prescriptionDocumentId: "doc-1",
      attestationId: "att-1",
      contentSource: "ocr_hints_only",
      snapshotJson: SNAPSHOT,
      snapshotHash: "hash-1",
      verificationReference: "ref-1",
      verificationPath: "/api/prescriptions/upload-document-verify/ref-1",
    });
    assertEquals(row.id, "artifact-2");
    assertEquals(typeof capturedParams?.[3], "string");
    assertEquals((capturedParams?.[3] as string).includes("\"schemaVersion\":1"), true);
  });
});

Deno.test("getByVerificationReference returns mapped row", testOpts, async () => {
  await withStubbedQuery((sql, params) => {
    if (sql.includes("verification_reference = $1") && params?.[0] === "ref-xyz") {
      return { rows: [sampleDbRow({ verification_reference: "ref-xyz" })] };
    }
    return { rows: [] };
  }, async () => {
    const row = await prescriptionDocumentAttestedArtifactRepository.getByVerificationReference(
      "ref-xyz",
    );
    assertEquals(row?.verificationReference, "ref-xyz");
  });
});
