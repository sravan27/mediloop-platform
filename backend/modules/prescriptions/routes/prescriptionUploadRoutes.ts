/**
 * Patient-uploaded prescription documents — presign + complete upload flow.
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  clientIpForAudit,
} from "../../auth/services/auditEventService.ts";
import {
  PrescriptionDocumentOcrServiceError,
  prescriptionDocumentOcrService,
} from "../services/prescriptionDocumentOcrService.ts";
import {
  PrescriptionUploadServiceError,
  prescriptionUploadService,
} from "../services/prescriptionUploadService.ts";
import type {
  PrescriptionDoctorAttestationRow,
  PrescriptionDoctorEmailLookupRow,
  PrescriptionOcrResultRow,
} from "../types/prescriptionTrust.types.ts";
import {
  ocrErrorMessageForClient,
  sanitizeOcrTrustEventMetadata,
} from "../ocr/sanitizeOcrClientError.ts";

const router = new Router();

type JwtUser = { id: string; role?: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseUuid(value: unknown): string | null {
  if (typeof value !== "string" || !UUID_RE.test(value.trim())) return null;
  return value.trim();
}

function roleLower(ctx: Context): string {
  return ((ctx.state.user as JwtUser)?.role || "").toLowerCase();
}

function requirePatient(ctx: Context): JwtUser | null {
  const user = ctx.state.user as JwtUser | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized", code: "unauthorized" };
    return null;
  }
  const role = roleLower(ctx);
  if (role !== "patient" && role !== "superadmin") {
    ctx.response.status = 403;
    ctx.response.body = { error: "Patients only", code: "forbidden" };
    return null;
  }
  return user;
}

function mapDocument(doc: Awaited<
  ReturnType<typeof prescriptionUploadService.listForPatient>
>[number]) {
  return {
    id: doc.id,
    patientId: doc.patientId,
    prescriptionId: doc.prescriptionId,
    uploadedByUserId: doc.uploadedByUserId,
    originalFileUrl: doc.originalFileUrl,
    originalFileHash: doc.originalFileHash,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    uploadSource: doc.uploadSource,
    trustStatus: doc.trustStatus,
    ocrStatus: doc.ocrStatus,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function postgresErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const top = (err as { code?: string }).code;
  if (top) return top;
  const fields = (err as { fields?: { code?: string } }).fields;
  return fields?.code;
}

function postgresErrorMessage(err: unknown): string {
  if (!err || typeof err !== "object") return "";
  const top = (err as { message?: string }).message;
  if (top) return top;
  const fields = (err as { fields?: { message?: string } }).fields;
  return fields?.message ?? "";
}

function mapOcrResult(result: PrescriptionOcrResultRow | null) {
  if (!result) return null;
  return {
    id: result.id,
    provider: result.provider,
    status: result.status,
    extractedDoctorName: result.extractedDoctorName,
    extractedDoctorEmail: result.extractedDoctorEmail,
    extractedRpps: result.extractedRpps,
    extractedPatientName: result.extractedPatientName,
    confidence: result.confidence,
    errorMessage: ocrErrorMessageForClient(result.errorMessage),
    processedAt: result.processedAt,
    createdAt: result.createdAt,
  };
}

function mapDoctorEmailLookup(lookup: PrescriptionDoctorEmailLookupRow | null) {
  if (!lookup) return null;
  return {
    id: lookup.id,
    lookupSource: lookup.lookupSource,
    inputEmail: lookup.inputEmail,
    inputName: lookup.inputName,
    matchedDoctorId: lookup.matchedDoctorId,
    matchedDoctorName: lookup.matchedDoctorName,
    matchedDoctorEmail: lookup.matchedDoctorEmail,
    matchStatus: lookup.matchStatus,
    confirmedByPatientAt: lookup.confirmedByPatientAt,
    createdAt: lookup.createdAt,
  };
}

function mapDoctorAttestation(
  attestation: PrescriptionDoctorAttestationRow | null,
) {
  if (!attestation) return null;
  return {
    id: attestation.id,
    doctorEmail: attestation.doctorEmail,
    status: attestation.status,
    provider: attestation.provider,
    requestedAt: attestation.requestedAt,
    expiresAt: attestation.expiresAt,
    openedAt: attestation.openedAt,
    attestedAt: attestation.attestedAt,
    declinedAt: attestation.declinedAt,
    externalSessionId: attestation.externalSessionId,
    providerLabel: attestation.provider,
  };
}

function handleServiceError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionUploadServiceError) {
    ctx.response.status = err.status;
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  if (err instanceof PrescriptionDocumentOcrServiceError) {
    ctx.response.status = err.status;
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  const pgCode = postgresErrorCode(err);
  const pgMessage = postgresErrorMessage(err);
  if (
    pgCode === "42P01" &&
    pgMessage.toLowerCase().includes("prescription_documents")
  ) {
    ctx.response.status = 503;
    ctx.response.body = {
      error:
        "Uploaded prescription storage is not available: run migration_123 (prescription_documents).",
      code: "prescription_documents_schema_missing",
    };
    return;
  }
  if (
    pgCode === "42P01" &&
    (pgMessage.toLowerCase().includes("prescription_ocr_results") ||
      pgMessage.toLowerCase().includes("prescription_doctor_email_lookups"))
  ) {
    ctx.response.status = 503;
    ctx.response.body = {
      error:
        "Prescription OCR is not available: run migration_124 (prescription_ocr_results).",
      code: "prescription_ocr_schema_missing",
    };
    return;
  }
  if (
    pgCode === "42P01" &&
    pgMessage.toLowerCase().includes("prescription_doctor_attestations")
  ) {
    ctx.response.status = 503;
    ctx.response.body = {
      error:
        "Doctor attestation is not available: run migration_125 (prescription_doctor_attestations).",
      code: "prescription_attestation_schema_missing",
    };
    return;
  }
  console.error("[prescriptionUploadRoutes]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal server error", code: "internal_error" };
}

router.post("/api/prescriptions/documents/upload/presign", async (ctx) => {
  const user = requirePatient(ctx);
  if (!user) return;

  let body: Record<string, unknown>;
  try {
    body = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON", code: "invalid_json" };
    return;
  }

  const contentType = String(body.contentType || body.content_type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();

  try {
    const presign = await prescriptionUploadService.createPresign({
      patientId: user.id,
      contentType,
    });
    ctx.response.status = 200;
    ctx.response.body = { ok: true, ...presign };
  } catch (err) {
    handleServiceError(ctx, err);
  }
});

router.post("/api/prescriptions/documents/upload/complete", async (ctx) => {
  const user = requirePatient(ctx);
  if (!user) return;

  let body: Record<string, unknown>;
  try {
    body = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON", code: "invalid_json" };
    return;
  }

  const documentId = parseUuid(body.documentId ?? body.document_id);
  const key = String(body.key || "").trim();
  const contentType = String(body.contentType || body.content_type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const fileHash = String(body.fileHash || body.file_hash || "").trim();
  const fileSize = Number(body.fileSize ?? body.file_size);

  if (!documentId || !key || !fileHash) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Missing required fields", code: "invalid_body" };
    return;
  }

  try {
    const document = await prescriptionUploadService.completeUpload({
      patientId: user.id,
      uploadedByUserId: user.id,
      documentId,
      key,
      contentType,
      fileSize,
      fileHash,
      uploadSource: String(body.uploadSource || "patient_dashboard"),
      ipAddress: clientIpForAudit(ctx.request.ip),
      userAgent: ctx.request.headers.get("user-agent"),
    });
    ctx.response.status = 201;
    ctx.response.body = { document: mapDocument(document) };
  } catch (err) {
    handleServiceError(ctx, err);
  }
});

router.get("/api/prescriptions/documents", async (ctx) => {
  const user = requirePatient(ctx);
  if (!user) return;

  try {
    const items = await prescriptionUploadService.listForPatient(user.id);
    ctx.response.status = 200;
    ctx.response.body = { items: items.map(mapDocument) };
  } catch (err) {
    handleServiceError(ctx, err);
  }
});

router.get("/api/prescriptions/documents/:id", async (ctx) => {
  const user = requirePatient(ctx);
  if (!user) return;

  const documentId = parseUuid(ctx.params.id);
  if (!documentId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid document id", code: "invalid_id" };
    return;
  }

  try {
    const detail = await prescriptionUploadService.getDetailForPatient(
      documentId,
      user.id,
    );
    ctx.response.status = 200;
    ctx.response.body = {
      document: mapDocument(detail.document),
      ocrResult: mapOcrResult(detail.ocrResult),
      doctorEmailLookup: mapDoctorEmailLookup(detail.doctorEmailLookup),
      doctorAttestation: mapDoctorAttestation(detail.doctorAttestation),
      linkedPrescription: detail.linkedPrescription,
      events: detail.events.map((event) => ({
        id: event.id,
        eventType: event.eventType,
        actorType: event.actorType,
        actorId: event.actorId,
        actorEmail: event.actorEmail,
        provider: event.provider,
        metadata: sanitizeOcrTrustEventMetadata(
          event.eventType,
          event.metadata,
        ),
        createdAt: event.createdAt,
      })),
    };
  } catch (err) {
    handleServiceError(ctx, err);
  }
});

router.post("/api/prescriptions/documents/:id/link-prescription", async (ctx) => {
  const user = requirePatient(ctx);
  if (!user) return;

  const documentId = parseUuid(ctx.params.id);
  if (!documentId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid document id", code: "invalid_id" };
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON", code: "invalid_json" };
    return;
  }

  const prescriptionId = parseUuid(
    body.prescriptionId ?? body.prescription_id,
  );
  if (!prescriptionId) {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "prescriptionId is required",
      code: "invalid_prescription_id",
    };
    return;
  }

  try {
    const result = await prescriptionUploadService.linkToPrescription({
      documentId,
      patientId: user.id,
      prescriptionId,
      actorUserId: user.id,
      ipAddress: clientIpForAudit(ctx.request.ip),
      userAgent: ctx.request.headers.get("user-agent"),
    });
    ctx.response.status = 200;
    ctx.response.body = {
      document: mapDocument(result.document),
      linkedPrescription: result.linkedPrescription,
    };
  } catch (err) {
    handleServiceError(ctx, err);
  }
});

router.post("/api/prescriptions/documents/:id/doctor-email/confirm", async (ctx) => {
  const user = requirePatient(ctx);
  if (!user) return;

  const documentId = parseUuid(ctx.params.id);
  if (!documentId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid document id", code: "invalid_id" };
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON", code: "invalid_json" };
    return;
  }

  try {
    const lookup = await prescriptionDocumentOcrService.confirmDoctorEmail({
      documentId,
      patientId: user.id,
      lookupId: parseUuid(body.lookupId ?? body.lookup_id),
      email: typeof body.email === "string" ? body.email : null,
    });
    ctx.response.status = 200;
    ctx.response.body = {
      doctorEmailLookup: mapDoctorEmailLookup(lookup),
    };
  } catch (err) {
    handleServiceError(ctx, err);
  }
});

router.post("/api/prescriptions/documents/:id/doctor-attestation/skip", async (ctx) => {
  const user = requirePatient(ctx);
  if (!user) return;

  const documentId = parseUuid(ctx.params.id);
  if (!documentId) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid document id", code: "invalid_id" };
    return;
  }

  try {
    await prescriptionDocumentOcrService.skipDoctorAttestation({
      documentId,
      patientId: user.id,
    });
    ctx.response.status = 200;
    ctx.response.body = { ok: true };
  } catch (err) {
    handleServiceError(ctx, err);
  }
});

export const prescriptionUploadRoutes = router;
