/**
 * Tenant isolation across the prescription-platform lifecycle.
 */

import { assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import {
  buildPlatformHarness,
  PLATFORM_IDS,
  PlatformStore,
  runPlatformLifecycle,
} from "../../utils/prescriptionPlatformStore.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

async function assertRejectsCode(
  fn: () => Promise<unknown>,
  code: string,
): Promise<void> {
  const err = await assertRejects(fn, PrescriptionServiceError);
  if (err.code !== code) {
    throw new Error(`expected code ${code}, got ${err.code}: ${err.message}`);
  }
}

Deno.test(
  "tenant isolation: other pharmacy cannot accept inbox",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const harness = buildPlatformHarness(store);

    await harness.prescriptionService.createDraft(harness.actors.doctor, {
      countryCode: "FR",
      patientId: PLATFORM_IDS.PATIENT_ID,
      prescriptionType: "normal",
      recurrenceType: "recurring",
    });
    await harness.prescriptionService.addItem(
      harness.actors.doctor,
      PLATFORM_IDS.RX_ID,
      {
        medicationCode: "MED-EXACT",
        medicationCodeSystem: "CIS",
        medicationName: "Doliprane 1000mg",
        prescribedQuantity: 30,
        unit: "tablet",
      },
    );
    await harness.prescriptionService.validate(
      harness.actors.doctor,
      PLATFORM_IDS.RX_ID,
    );
    await harness.prescriptionService.sign(
      harness.actors.doctor,
      PLATFORM_IDS.RX_ID,
    );
    await harness.routingService.routeToPharmacy(
      harness.actors.patient,
      PLATFORM_IDS.RX_ID,
      { pharmacyTenantId: PLATFORM_IDS.PHARMACY_TENANT },
    );

    await assertRejectsCode(
      () =>
        harness.inboxService.accept(
          harness.actors.otherPharmacist,
          PLATFORM_IDS.INBOX_ID,
        ),
      "inbox_not_found",
    );
  },
);

Deno.test(
  "tenant isolation: other pharmacy cannot assemble or seal package after lifecycle",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const harness = buildPlatformHarness(store);
    await runPlatformLifecycle(harness);

    await assertRejectsCode(
      () =>
        harness.packagingService.getPackage(
          harness.actors.otherPharmacist,
          PLATFORM_IDS.PACKAGE_ID,
        ),
      "package_not_found",
    );

    await assertRejectsCode(
      () =>
        harness.packagingService.sealPackage(
          harness.actors.otherPharmacist,
          PLATFORM_IDS.PACKAGE_ID,
          {},
        ),
      "package_not_found",
    );
  },
);

Deno.test(
  "tenant isolation: doctor from other tenant cannot validate signed-path rx",
  testOpts,
  async () => {
    const store = new PlatformStore();
    const harness = buildPlatformHarness(store);

    await harness.prescriptionService.createDraft(harness.actors.doctor, {
      countryCode: "FR",
      patientId: PLATFORM_IDS.PATIENT_ID,
      prescriptionType: "normal",
      recurrenceType: "recurring",
    });
    await harness.prescriptionService.addItem(
      harness.actors.doctor,
      PLATFORM_IDS.RX_ID,
      {
        medicationCode: "MED-EXACT",
        medicationCodeSystem: "CIS",
        medicationName: "Doliprane 1000mg",
        prescribedQuantity: 30,
        unit: "tablet",
      },
    );

    const otherDoctor = {
      ...harness.actors.doctor,
      tenantId: PLATFORM_IDS.OTHER_PHARMACY,
      membershipId: "other-doc-mem",
    };

    await assertRejectsCode(
      () => harness.prescriptionService.validate(otherDoctor, PLATFORM_IDS.RX_ID),
      "tenant_mismatch",
    );
  },
);
