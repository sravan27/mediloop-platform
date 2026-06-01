import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import { prescriptionDocumentRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionDocumentRepository.ts";
import { prescriptionOcrRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionOcrRepository.ts";
import { prescriptionDocumentOcrService } from "../../../backend/modules/prescriptions/services/prescriptionDocumentOcrService.ts";
import { doctorDirectoryLookupService } from "../../../backend/modules/prescriptions/services/doctorDirectoryLookupService.ts";
import { prescriptionDoctorAttestationService } from "../../../backend/modules/prescriptions/services/prescriptionDoctorAttestationService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const DOC_ID = "11111111-1111-1111-8111-111111111111";
const PATIENT_ID = "22222222-2222-1111-8111-222222222222";

type Restore = () => void;

function patchMethod<T extends object, K extends keyof T>(
  obj: T,
  key: K,
  replacement: T[K],
): Restore {
  const original = obj[key];
  obj[key] = replacement;
  return () => {
    obj[key] = original;
  };
}

function baseDocument(ocrStatus = "PENDING") {
  return {
    id: DOC_ID,
    prescriptionId: null,
    patientId: PATIENT_ID,
    uploadedByUserId: PATIENT_ID,
    originalFileUrl: "https://r2.example/doc.jpg",
    originalFileKey: "prescription-documents/patient/doc.jpg",
    originalFileHash: "abc",
    mimeType: "image/jpeg",
    fileSize: 1234,
    uploadSource: "patient_upload",
    trustStatus: "PATIENT_UPLOADED",
    ocrStatus,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

Deno.test({
  ...testOpts,
  name: "processDocument marks SKIPPED and emits trust event when patient opted out",
  async fn() {
    const updates: string[] = [];
    const events: string[] = [];
    const inserted: Array<{ provider: string; status: string; errorMessage?: string | null }> = [];

    const restores: Restore[] = [];
    try {
      restores.push(
        patchMethod(
          prescriptionDocumentRepository,
          "getById",
          (async () => baseDocument("PENDING")) as typeof prescriptionDocumentRepository.getById,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionDocumentRepository,
          "updateOcrStatus",
          (async (_docId: string, status: string) => {
            updates.push(status);
          }) as typeof prescriptionDocumentRepository.updateOcrStatus,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionDocumentRepository,
          "insertTrustEvent",
          (async (input) => {
            events.push(input.eventType);
            return {
              id: "event-1",
              prescriptionDocumentId: input.prescriptionDocumentId,
              eventType: input.eventType,
              actorType: input.actorType,
              actorId: input.actorId ?? null,
              actorEmail: input.actorEmail ?? null,
              provider: input.provider ?? null,
              metadata: input.metadata ?? null,
              createdAt: new Date().toISOString(),
            };
          }) as typeof prescriptionDocumentRepository.insertTrustEvent,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionOcrRepository,
          "insertOcrResult",
          (async (input) => {
            inserted.push({
              provider: input.provider,
              status: input.status,
              errorMessage: input.errorMessage,
            });
            return {
              id: "ocr-1",
              prescriptionDocumentId: input.prescriptionDocumentId,
              provider: input.provider,
              status: input.status,
              rawText: null,
              extractedDoctorName: null,
              extractedDoctorEmail: null,
              extractedRpps: null,
              extractedPatientName: null,
              confidence: null,
              errorMessage: input.errorMessage ?? null,
              processedAt: input.processedAt ?? null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
          }) as typeof prescriptionOcrRepository.insertOcrResult,
        ),
      );
      restores.push(
        patchMethod(
          postgresService,
          "query",
          (async (sql: string) => {
            if (sql.includes("allow_third_party_ocr")) {
              return { rows: [{ allow_third_party_ocr: false }] };
            }
            throw new Error(`unexpected query: ${sql}`);
          }) as typeof postgresService.query,
        ),
      );

      await prescriptionDocumentOcrService.processDocument(DOC_ID);

      assertEquals(updates, ["PROCESSING", "SKIPPED"]);
      assertEquals(inserted.length, 1);
      assertEquals(inserted[0].provider, "disabled_by_patient");
      assertEquals(inserted[0].status, "SKIPPED");
      assertEquals(
        events.includes("PRESCRIPTION_DOCUMENT_OCR_SKIPPED_BY_PREFERENCE"),
        true,
      );
      assertEquals(events.includes("PRESCRIPTION_DOCUMENT_OCR_STARTED"), false);
    } finally {
      for (const restore of restores.reverse()) restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "confirmDoctorEmail still works when document OCR status is SKIPPED",
  async fn() {
    const events: string[] = [];
    const attestationCalls: string[] = [];

    const restores: Restore[] = [];
    try {
      restores.push(
        patchMethod(
          prescriptionDocumentRepository,
          "getByIdForPatient",
          (async () => baseDocument("SKIPPED")) as typeof prescriptionDocumentRepository.getByIdForPatient,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionDocumentRepository,
          "insertTrustEvent",
          (async (input) => {
            events.push(input.eventType);
            return {
              id: "event-2",
              prescriptionDocumentId: input.prescriptionDocumentId,
              eventType: input.eventType,
              actorType: input.actorType,
              actorId: input.actorId ?? null,
              actorEmail: input.actorEmail ?? null,
              provider: input.provider ?? null,
              metadata: input.metadata ?? null,
              createdAt: new Date().toISOString(),
            };
          }) as typeof prescriptionDocumentRepository.insertTrustEvent,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionOcrRepository,
          "listDoctorEmailLookups",
          (async () => []) as typeof prescriptionOcrRepository.listDoctorEmailLookups,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionOcrRepository,
          "getLatestDoctorEmailLookup",
          (async () => null) as typeof prescriptionOcrRepository.getLatestDoctorEmailLookup,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionOcrRepository,
          "getOcrResultByDocumentId",
          (async () => null) as typeof prescriptionOcrRepository.getOcrResultByDocumentId,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionOcrRepository,
          "insertDoctorEmailLookup",
          (async () => ({
            id: "lookup-1",
            prescriptionDocumentId: DOC_ID,
            ocrResultId: null,
            lookupSource: "patient_provided",
            inputEmail: "doctor@example.com",
            inputName: null,
            matchedDoctorId: null,
            matchedDoctorName: null,
            matchedDoctorEmail: null,
            matchStatus: "NOT_FOUND",
            confirmedByPatientAt: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })) as typeof prescriptionOcrRepository.insertDoctorEmailLookup,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionOcrRepository,
          "confirmDoctorEmailLookup",
          (async () => ({
            id: "lookup-1",
            prescriptionDocumentId: DOC_ID,
            ocrResultId: null,
            lookupSource: "patient_provided",
            inputEmail: "doctor@example.com",
            inputName: null,
            matchedDoctorId: null,
            matchedDoctorName: null,
            matchedDoctorEmail: null,
            matchStatus: "CONFIRMED",
            confirmedByPatientAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })) as typeof prescriptionOcrRepository.confirmDoctorEmailLookup,
        ),
      );
      restores.push(
        patchMethod(
          doctorDirectoryLookupService,
          "assertValidEmail",
          ((_: string) => {}) as typeof doctorDirectoryLookupService.assertValidEmail,
        ),
      );
      restores.push(
        patchMethod(
          doctorDirectoryLookupService,
          "lookupByEmail",
          (async () => null) as typeof doctorDirectoryLookupService.lookupByEmail,
        ),
      );
      restores.push(
        patchMethod(
          prescriptionDoctorAttestationService,
          "requestAttestation",
          (async (input) => {
            attestationCalls.push(input.documentId);
            return {} as unknown;
          }) as typeof prescriptionDoctorAttestationService.requestAttestation,
        ),
      );

      const confirmed = await prescriptionDocumentOcrService.confirmDoctorEmail({
        documentId: DOC_ID,
        patientId: PATIENT_ID,
        email: "doctor@example.com",
      });

      assertEquals(confirmed.matchStatus, "CONFIRMED");
      assertEquals(attestationCalls, [DOC_ID]);
      assertEquals(events.includes("DOCTOR_EMAIL_CONFIRMED"), true);
      assertEquals(events.includes("DOCTOR_DIRECTORY_MATCH_NOT_FOUND"), true);
    } finally {
      for (const restore of restores.reverse()) restore();
    }
  },
});
