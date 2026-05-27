/**

 * Secured prescription operational hardening — PR 2 tests.

 */



import {

  assertEquals,

  assertRejects,

} from "https://deno.land/std@0.224.0/assert/mod.ts";

import { SecuredPrescriptionService } from "../../../backend/modules/prescriptions/services/securedPrescriptionService.ts";

import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

import type {

  Prescription,

  PrescriptionItem,

} from "../../../backend/modules/prescriptions/types/index.ts";

import { computeSecuredArtifactExpiresAt } from "../../../backend/modules/prescriptions/services/securedPrescriptionExpiry.ts";

import { resolveArtifactLifecycleStatus } from "../../../backend/modules/prescriptions/services/securedArtifactStatus.ts";

import type { SecuredPrescriptionArtifact } from "../../../backend/modules/prescriptions/types/securedPrescription.ts";

import type { PrescriptionSigner } from "../../../backend/modules/prescriptions/services/signing/PrescriptionSigner.ts";

import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";



const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;



const RX_ID = "11111111-1111-4111-8111-111111111111";

const ART_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const TENANT = "44444444-4444-4444-8444-444444444444";

const DOCTOR = "33333333-3333-4333-8333-333333333333";

const MEMBERSHIP = "55555555-5555-4555-8555-555555555555";

const PHARMACY = "77777777-7777-4777-8777-777777777777";



const doctor: PrescriptionActor = {

  userId: DOCTOR,

  role: "doctor",

  tenantId: TENANT,

  membershipId: MEMBERSHIP,

};



const pharmacist: PrescriptionActor = {

  userId: "88888888-8888-4888-8888-888888888888",

  role: "pharmacist",

  tenantId: PHARMACY,

  membershipId: "99999999-9999-4999-8999-999999999999",

};



const patient: PrescriptionActor = {

  userId: "22222222-2222-4222-8222-222222222222",

  role: "patient",

  tenantId: TENANT,

  membershipId: MEMBERSHIP,

};


function signedRx(overrides: Partial<Prescription> = {}): Prescription {

  return {

    id: RX_ID,

    countryCode: "FR",

    patientId: "22222222-2222-4222-8222-222222222222",

    animalId: null,

    prescriberUserId: DOCTOR,

    professionalTenantId: TENANT,

    createdByMembershipId: MEMBERSHIP,

    prescriberType: "doctor",

    prescriptionType: "normal",

    recurrenceType: "one_off",

    status: "signed",

    secureControlStatus: "not_secure",

    officialSystemStatus: "not_submitted",

    prescriptionSecurityLevel: "mediloop_secured",

    jurisdiction: "FR",

    officialSubmissionStatus: "unavailable",

    clinicalContext: null,

    officialPrescriptionId: null,

    officialPrescriptionQrPayloadRef: null,

    signedDocumentFileId: null,

    expiresAt: "2027-01-01T00:00:00.000Z",

    signedAt: "2026-05-13T12:00:00.000Z",

    cancelledAt: null,

    cancellationReason: null,

    createdAt: "2026-05-13T00:00:00.000Z",

    updatedAt: "2026-05-13T12:00:00.000Z",

    ...overrides,

  };

}



function artifact(

  overrides: Partial<SecuredPrescriptionArtifact> = {},

): SecuredPrescriptionArtifact {

  return {

    id: ART_ID,

    prescriptionId: RX_ID,

    artifactType: "canonical_payload",

    payloadHash: "a".repeat(64),

    signatureAlgorithm: "test",

    signedByUserId: DOCTOR,

    signedByMembershipId: MEMBERSHIP,

    professionalTenantId: TENANT,

    jurisdiction: "FR",

    expiresAt: new Date(Date.now() + 86400000).toISOString(),

    createdAt: "2026-05-13T12:00:00.000Z",

    revokedAt: null,

    metadata: {},

    ...overrides,

  };

}



const fakeSigner: PrescriptionSigner = {

  algorithm: "test-alg",

  signerKind: "local_dev",

  sign: async (input) => ({

    schemaVersion: 1,

    payloadHash: input.payloadHash,

    signatureAlgorithm: "test-alg",

    signatureValue: "sig:test",

    signedAt: input.signedAt,

    signerKind: "local_dev",

  }),

};



Deno.test("controlled prescription uses stricter expiry", testOpts, () => {

  Deno.env.set("MEDILOOP_SECURED_EXPIRY_FR_DAYS", "90");

  Deno.env.set("MEDILOOP_SECURED_EXPIRY_CONTROLLED_DAYS", "30");

  const rx = signedRx();

  const items = [{

    id: "i1",

    prescriptionId: RX_ID,

    medicationCode: "x",

    medicationCodeSystem: "CIP",

    medicationName: "Med",

    activeSubstance: null,

    dosageForm: null,

    strength: null,

    prescribedQuantity: 1,

    unit: "tablet",

    boxSize: null,

    doseAmount: null,

    doseUnit: null,

    frequencyPerDay: null,

    durationDays: null,

    route: null,

    substitutionAllowed: true,

    genericGroupCode: null,

    isControlledOrSecured: true,

    instructions: null,

    createdAt: "2026-05-13T00:00:00.000Z",

  }] as PrescriptionItem[];

  const now = Date.parse("2026-05-13T00:00:00.000Z");

  const exp = computeSecuredArtifactExpiresAt(rx, items, "FR", now);

  const days = (Date.parse(exp) - now) / (24 * 60 * 60 * 1000);

  assertEquals(Math.round(days), 30);

});



Deno.test("superseded artifact status", testOpts, () => {

  const a = artifact({

    revokedAt: "2026-05-14T00:00:00.000Z",

    metadata: { supersededByArtifactId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },

  });

  assertEquals(resolveArtifactLifecycleStatus(a), "superseded");

});



Deno.test("revoked token returns revoked on public verify", testOpts, async () => {

  const { hashTokenOpaque } = await import("../../../backend/modules/prescriptions/services/canonicalJson.ts");

  const token = "opaque-verify-token-abc123xyz";

  const tokenHash = await hashTokenOpaque(token);

  let loggedResult: string | undefined;



  const service = new SecuredPrescriptionService(

    { findById: () => Promise.resolve(signedRx()) } as never,

    {

      findById: () => Promise.resolve(artifact()),

    } as never,

    {

      findByTokenHash: () =>

        Promise.resolve({

          id: "tok",

          prescriptionId: RX_ID,

          artifactId: ART_ID,

          tokenHash,

          expiresAt: new Date(Date.now() + 60_000).toISOString(),

          revokedAt: "2026-05-14T00:00:00.000Z",

          createdAt: new Date().toISOString(),

        }),

    } as never,

    {

      log: (input: { verificationResult: string }) => {

        loggedResult = input.verificationResult;

        return Promise.resolve();

      },

    } as never,

    {} as never,

    fakeSigner,

  );



  const res = await service.verifyPublic(token);

  assertEquals(res.result, "revoked");

  assertEquals(loggedResult, "revoked");

});



Deno.test("superseded artifact returns superseded on public verify", testOpts, async () => {

  const { hashTokenOpaque } = await import("../../../backend/modules/prescriptions/services/canonicalJson.ts");

  const token = "opaque-verify-token-abc123xyz";

  const tokenHash = await hashTokenOpaque(token);



  const service = new SecuredPrescriptionService(

    { findById: () => Promise.resolve(signedRx()) } as never,

    {

      findById: () =>

        Promise.resolve(artifact({

          revokedAt: "2026-05-14T00:00:00.000Z",

          metadata: { supersededByArtifactId: "new-art" },

        })),

    } as never,

    {

      findByTokenHash: () =>

        Promise.resolve({

          id: "tok",

          prescriptionId: RX_ID,

          artifactId: ART_ID,

          tokenHash,

          expiresAt: new Date(Date.now() + 60_000).toISOString(),

          revokedAt: null,

          createdAt: new Date().toISOString(),

        }),

    } as never,

    { log: () => Promise.resolve() } as never,

    {} as never,

    fakeSigner,

  );



  const res = await service.verifyPublic(token);

  assertEquals(res.result, "superseded");

});



Deno.test("prescriber can revoke artifact with audit and outbox", testOpts, async () => {

  let outboxType: string | undefined;

  let auditPurpose: string | undefined;



  const artifactRepo = {

    findById: () => Promise.resolve(artifact()),

    revokeArtifact: () => Promise.resolve(artifact({ revokedAt: new Date().toISOString() })),

    revokeAllForPrescription: () => Promise.resolve([ART_ID]),

  };



  const service = new SecuredPrescriptionService(

    {

      findById: () => Promise.resolve(signedRx()),

    } as never,

    artifactRepo as never,

    {

      revokeByPrescriptionId: () => Promise.resolve(),

    } as never,

    { log: () => Promise.resolve() } as never,

    {

      appendEvent: (input: { eventType: string }) => {

        outboxType = input.eventType;

        return Promise.resolve("evt");

      },

    } as never,

    fakeSigner,

    async (fn) => await fn({ query: async () => ({ rows: [] }) } as QueryRunner),

    async (input: { purpose: string }) => {

      auditPurpose = input.purpose;

    },

  );



  const result = await service.revokeArtifact(doctor, RX_ID, ART_ID);

  assertEquals(result.revokedArtifactIds.length, 1);

  assertEquals(outboxType, "prescription.secured_revoked");

  assertEquals(auditPurpose, "prescription.secured_revoked");

});



Deno.test("wrong tenant cannot revoke", testOpts, async () => {

  const service = new SecuredPrescriptionService(

    {

      findById: () => Promise.resolve(signedRx()),

    } as never,

    {} as never,

    {} as never,

    {} as never,

    {} as never,

    fakeSigner,

  );

  const err = await assertRejects(

    () =>

      service.revokeArtifact(

        { ...doctor, tenantId: "99999999-9999-4999-8999-999999999999" },

        RX_ID,

        ART_ID,

      ),

    PrescriptionServiceError,

  );

  assertEquals(err.code, "prescription_not_found");

});



Deno.test("pharmacist cannot revoke", testOpts, async () => {

  const service = new SecuredPrescriptionService(

    {

      findById: () => Promise.resolve(signedRx()),

    } as never,

    { findById: () => Promise.resolve(artifact()) } as never,

    {} as never,

    {} as never,

    {} as never,

    fakeSigner,

  );

  const err = await assertRejects(

    () => service.revokeArtifact(pharmacist, RX_ID, ART_ID),

    PrescriptionServiceError,

  );

  assertEquals(err.code, "role_cannot_prescribe");

});



Deno.test("patient cannot revoke", testOpts, async () => {

  const service = new SecuredPrescriptionService(

    {

      findById: () => Promise.resolve(signedRx()),

    } as never,

    { findById: () => Promise.resolve(artifact()) } as never,

    {} as never,

    {} as never,

    {} as never,

    fakeSigner,

  );

  const err = await assertRejects(

    () => service.revokeArtifact(patient, RX_ID, ART_ID),

    PrescriptionServiceError,

  );

  assertEquals(err.code, "role_cannot_prescribe");

});



Deno.test("authenticated pharmacy verify is richer but has no PHI", testOpts, async () => {

  const canonical = artifact({

    metadata: {

      canonical: {

        items: [{ id: "1" }, { id: "2" }],

      },

    },

  });



  const origQuery = postgresService.query.bind(postgresService);
  postgresService.query = async (sql: string, params?: unknown[]) => {
    if (String(sql).includes("pharmacy_prescription_inbox")) {
      return { rows: [{ ok: 1 }] };
    }
    return await origQuery(sql, params);
  };

  const service = new SecuredPrescriptionService(
    {
      findById: () => Promise.resolve(signedRx()),
    } as never,
    {
      listByPrescriptionId: () => Promise.resolve([canonical]),
    } as never,
    {} as never,
    { log: () => Promise.resolve() } as never,
    {} as never,
    fakeSigner,
  );



  const res = await service.verifyAuthenticated(pharmacist, RX_ID);

  assertEquals(res.result, "valid");

  assertEquals(res.lineItemCount, 2);

  assertEquals(res.hasSignedPdfArtifact, false);

  assertEquals(res.signedPdfPlaceholderNote.includes("Signed PDF"), true);

  const json = JSON.stringify(res);

  assertEquals(json.includes("Amoxicillin"), false);

  assertEquals(json.includes("patientId"), false);

});


