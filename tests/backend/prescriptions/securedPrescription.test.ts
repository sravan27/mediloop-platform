/**
 * Secured prescription layer (Level 2) — PR 1 unit tests.
 */

import {
  assertEquals,
  assertNotEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { SecuredPrescriptionService } from "../../../backend/modules/prescriptions/services/securedPrescriptionService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  Prescription,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";
import { buildSecuredCanonicalPayload } from "../../../backend/modules/prescriptions/services/securedCanonicalBuilder.ts";
import { hashCanonicalValue } from "../../../backend/modules/prescriptions/services/canonicalJson.ts";
import type { PrescriptionSigner } from "../../../backend/modules/prescriptions/services/signing/PrescriptionSigner.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";
import {
  franceOfficialPrescriptionAdapter,
  luxembourgOfficialPrescriptionAdapter,
} from "../../../backend/modules/prescriptions/adapters/officialPrescriptionAdapters.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function enableDevSigner(): void {
  Deno.env.set("MEDILOOP_DEV_PRESCRIPTION_SIGNER", "1");
}

const RX_ID = "11111111-1111-4111-8111-111111111111";
const TENANT = "44444444-4444-4444-8444-444444444444";
const DOCTOR = "33333333-3333-4333-8333-333333333333";
const MEMBERSHIP = "55555555-5555-4555-8555-555555555555";

const doctor: PrescriptionActor = {
  userId: DOCTOR,
  role: "doctor",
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
    prescriptionSecurityLevel: "internal",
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

function fakeItem(): PrescriptionItem {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    prescriptionId: RX_ID,
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP",
    medicationName: "Amoxicillin",
    activeSubstance: null,
    dosageForm: null,
    strength: null,
    prescribedQuantity: 20,
    unit: "tablet",
    boxSize: null,
    doseAmount: 1,
    doseUnit: "tablet",
    frequencyPerDay: 2,
    durationDays: 7,
    route: "oral",
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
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

Deno.test("canonical hash is deterministic", testOpts, async () => {
  const rx = signedRx();
  const items = [fakeItem()];
  const a = buildSecuredCanonicalPayload(rx, items, null);
  const b = buildSecuredCanonicalPayload(rx, items, null);
  const h1 = await hashCanonicalValue(a);
  const h2 = await hashCanonicalValue(b);
  assertEquals(h1, h2);
  assertEquals(h1.length, 64);
});

Deno.test("cannot secure unsigned prescription", testOpts, async () => {
  enableDevSigner();
  const service = new SecuredPrescriptionService(
    {
      findById: () => Promise.resolve(signedRx({ status: "draft" })),
      listItems: () => Promise.resolve([fakeItem()]),
    } as never,
    {} as never,
    {} as never,
    { log: () => Promise.resolve() } as never,
    {} as never,
    fakeSigner,
  );
  const err = await assertRejects(
    () => service.secure(doctor, RX_ID),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "prescription_not_signed");
});

Deno.test("prescriber can secure signed prescription", testOpts, async () => {
  enableDevSigner();
  let outboxType: string | undefined;
  let auditCount = 0;
  const artifacts: unknown[] = [];

  const artifactRepo = {
    findLatestCanonicalHash: () => Promise.resolve(null),
    supersedeActiveArtifacts: () => Promise.resolve([]),
    findById: () => Promise.resolve(null),
    insert: (input: unknown) => {
      artifacts.push(input);
      return Promise.resolve({
        id: `art-${artifacts.length}`,
        prescriptionId: RX_ID,
        artifactType: (input as { artifactType: string }).artifactType,
        payloadHash: "a".repeat(64),
        signatureAlgorithm: "test",
        signedByUserId: DOCTOR,
        signedByMembershipId: MEMBERSHIP,
        professionalTenantId: TENANT,
        jurisdiction: "FR",
        expiresAt: null,
        createdAt: new Date().toISOString(),
        revokedAt: null,
        metadata: {},
      });
    },
    listByPrescriptionId: () =>
      Promise.resolve(artifacts.map((_, i) => ({
        id: `art-${i + 1}`,
        prescriptionId: RX_ID,
        artifactType: "canonical_payload",
        payloadHash: "b".repeat(64),
        signatureAlgorithm: "test",
        signedByUserId: DOCTOR,
        signedByMembershipId: MEMBERSHIP,
        professionalTenantId: TENANT,
        jurisdiction: "FR",
        expiresAt: null,
        createdAt: new Date().toISOString(),
        revokedAt: null,
        metadata: {},
      }))),
  };

  const service = new SecuredPrescriptionService(
    {
      findById: () => Promise.resolve(signedRx()),
      listItems: () => Promise.resolve([fakeItem()]),
      markMediloopSecured: () =>
        Promise.resolve(signedRx({
          prescriptionSecurityLevel: "mediloop_secured",
          officialSubmissionStatus: "unavailable",
        })),
    } as never,
    artifactRepo as never,
    { insert: () => Promise.resolve({ id: "tok-1", prescriptionId: RX_ID, artifactId: "art-3", tokenHash: "c".repeat(64), expiresAt: new Date().toISOString(), revokedAt: null, createdAt: new Date().toISOString() }) } as never,
    { log: () => Promise.resolve() } as never,
    {
      appendEvent: (input: { eventType: string }) => {
        outboxType = input.eventType;
        return Promise.resolve("evt-1");
      },
    } as never,
    fakeSigner,
    async (fn) => await fn({ query: async () => ({ rows: [{ name: "Clinic A" }] }) } as QueryRunner),
    async () => {
      auditCount++;
    },
  );

  const result = await service.secure(doctor, RX_ID);
  assertEquals(result.securityLevel, "mediloop_secured");
  assertEquals(result.officialSubmissionStatus, "unavailable");
  assertEquals(outboxType, "prescription.secured_created");
  assertEquals(auditCount, 2);
  assertNotEquals(result.verificationToken.length, 0);
  assertEquals(result.verificationToken.includes(RX_ID), false);
});

Deno.test("wrong tenant blocked", testOpts, async () => {
  enableDevSigner();
  const service = new SecuredPrescriptionService(
    {
      findById: () => Promise.resolve(signedRx()),
      listItems: () => Promise.resolve([fakeItem()]),
    } as never,
    {} as never,
    {} as never,
    { log: () => Promise.resolve() } as never,
    {} as never,
    fakeSigner,
  );
  const err = await assertRejects(
    () =>
      service.secure(
        { ...doctor, tenantId: "99999999-9999-4999-8999-999999999999" },
        RX_ID,
      ),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "prescription_not_found");
});

Deno.test("public verify returns minimal safe result", testOpts, async () => {
  const token = "opaque-verify-token-abc123xyz";
  const { hashTokenOpaque } = await import("../../../backend/modules/prescriptions/services/canonicalJson.ts");
  const tokenHash = await hashTokenOpaque(token);

  const service = new SecuredPrescriptionService(
    {
      findById: () =>
        Promise.resolve(signedRx({
          prescriptionSecurityLevel: "mediloop_secured",
        })),
    } as never,
    {
      findById: () =>
        Promise.resolve({
          id: "art",
          prescriptionId: RX_ID,
          artifactType: "verification_qr",
          payloadHash: "a".repeat(64),
          signatureAlgorithm: null,
          signedByUserId: DOCTOR,
          signedByMembershipId: MEMBERSHIP,
          professionalTenantId: TENANT,
          jurisdiction: "FR",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          createdAt: new Date().toISOString(),
          revokedAt: null,
          metadata: {},
        }),
    } as never,
    {
      findByTokenHash: (h: string) =>
        Promise.resolve(
          h === tokenHash
            ? {
              id: "tok",
              prescriptionId: RX_ID,
              artifactId: "art",
              tokenHash: h,
              expiresAt: new Date(Date.now() + 60_000).toISOString(),
              revokedAt: null,
              createdAt: new Date().toISOString(),
            }
            : null,
        ),
    } as never,
    { log: () => Promise.resolve() } as never,
    {} as never,
    fakeSigner,
    async (fn) =>
      await fn({ query: async () => ({ rows: [{ name: "Safe Clinic" }] }) } as QueryRunner) as never,
  );

  const res = await service.verifyPublic(token);
  assertEquals(res.result, "valid");
  assertEquals(res.prescriptionStatus, "signed");
  assertEquals(JSON.stringify(res).includes("Amoxicillin"), false);
  assertEquals(JSON.stringify(res).includes("patientId"), false);
});

Deno.test("expired token returns expired", testOpts, async () => {
  const service = new SecuredPrescriptionService(
    {} as never,
    { findById: () => Promise.resolve(null) } as never,
    {
      findByTokenHash: () =>
        Promise.resolve({
          id: "tok",
          prescriptionId: RX_ID,
          artifactId: "art",
          tokenHash: "d".repeat(64),
          expiresAt: "2020-01-01T00:00:00.000Z",
          revokedAt: null,
          createdAt: "2020-01-01T00:00:00.000Z",
        }),
    } as never,
    { log: () => Promise.resolve() } as never,
    {} as never,
    fakeSigner,
  );
  const res = await service.verifyPublic("some-token-value-here-1234567890ab");
  assertEquals(res.result, "expired");
});

Deno.test("France/Lux official adapters disabled by default", testOpts, () => {
  assertEquals(franceOfficialPrescriptionAdapter.isEnabled(), false);
  assertEquals(luxembourgOfficialPrescriptionAdapter.isEnabled(), false);
});
