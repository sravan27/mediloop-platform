import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PrescriptionRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionRepository.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

type CapturedQuery = { sql: string; params: unknown[] };
function stubPostgresQuery(
  responder: (sql: string, params: unknown[]) => { rows: Record<string, unknown>[] },
): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql: string, params?: unknown[]) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve(responder(sql, params ?? []));
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query = original;
    },
  };
}

const RX_ROW = {
  id: "rx-uuid-1",
  country_code: "FR",
  patient_id: "patient-uuid-1",
  animal_id: null,
  prescriber_user_id: "doc-uuid-1",
  professional_tenant_id: "tenant-uuid-1",
  created_by_membership_id: null,
  prescriber_type: "doctor",
  prescription_type: "normal",
  recurrence_type: "one_off",
  status: "draft",
  secure_control_status: "not_secure",
  official_system_status: "not_submitted",
  clinical_context: "Acute pharyngitis",
  official_prescription_id: null,
  official_prescription_qr_payload_ref: null,
  signed_document_file_id: null,
  expires_at: null,
  signed_at: null,
  cancelled_at: null,
  cancellation_reason: null,
  created_at: "2026-05-13T00:00:00.000Z",
  updated_at: "2026-05-13T00:00:00.000Z",
};

const ITEM_ROW = {
  id: "item-uuid-1",
  prescription_id: "rx-uuid-1",
  medication_code: "3400930000000",
  medication_code_system: "CIP",
  medication_name: "Amoxicillin 500mg",
  active_substance: "amoxicillin",
  dosage_form: "capsule",
  strength: "500mg",
  prescribed_quantity: 60,
  unit: "capsule",
  box_size: 30,
  dose_amount: 1,
  dose_unit: "capsule",
  frequency_per_day: 2,
  duration_days: 30,
  route: "oral",
  substitution_allowed: true,
  generic_group_code: "GROUP-AMOX",
  is_controlled_or_secured: false,
  instructions: "Take with water",
  created_at: "2026-05-13T00:00:00.000Z",
};

const FULFILMENT_ROW = {
  id: "ful-uuid-1",
  prescription_item_id: "item-uuid-1",
  fulfilled_quantity: 30,
  remaining_quantity: 30,
  status: "partially_dispensed",
  last_order_id: "order-uuid-1",
  created_at: "2026-05-13T00:00:00.000Z",
  updated_at: "2026-05-13T00:00:00.000Z",
};

Deno.test({
  ...testOpts,
  name: "createDraft — inserts core prescription fields and returns mapped row",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [RX_ROW] }));

    try {
      const repo = new PrescriptionRepository();
      const result = await repo.createDraft({
        countryCode: "FR",
        patientId: "patient-uuid-1",
        prescriberUserId: "doc-uuid-1",
        professionalTenantId: "tenant-uuid-1",
        createdByMembershipId: "membership-uuid-1",
        prescriberType: "doctor",
        prescriptionType: "normal",
        recurrenceType: "one_off",
        clinicalContext: "Acute pharyngitis",
      });

      assertEquals(result.id, "rx-uuid-1");
      assertEquals(result.status, "draft");
      assertEquals(result.countryCode, "FR");
      assertEquals(result.animalId, null);
      assertEquals(result.prescriptionType, "normal");
      assertEquals(result.professionalTenantId, "tenant-uuid-1");
      assertEquals(result.createdByMembershipId, null);

      const call = stub.captured[0];
      assertEquals(call.sql.includes("INSERT INTO prescriptions"), true);
      assertEquals(call.sql.includes("professional_tenant_id"), true);
      assertEquals(call.sql.includes("created_by_membership_id"), true);
      assertEquals(call.params[0], "FR");
      assertEquals(call.params[1], "patient-uuid-1");
      assertEquals(call.params[2], null); // animal_id
      assertEquals(call.params[3], "doc-uuid-1");
      assertEquals(call.params[4], "tenant-uuid-1"); // professional_tenant_id
      assertEquals(call.params[5], "membership-uuid-1"); // created_by_membership_id
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft — passes animal_id through for vet prescriptions",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...RX_ROW, animal_id: "pet-uuid-1" }] }));

    try {
      const repo = new PrescriptionRepository();
      const result = await repo.createDraft({
        countryCode: "FR",
        patientId: "owner-uuid-1",
        animalId: "pet-uuid-1",
        prescriberUserId: "vet-uuid-1",
        professionalTenantId: "tenant-uuid-1",
        prescriberType: "veterinarian",
        prescriptionType: "normal",
        recurrenceType: "one_off",
      });

      assertEquals(result.animalId, "pet-uuid-1");
      assertEquals(stub.captured[0].params[2], "pet-uuid-1");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "findById — returns mapped prescription or null",
  async fn() {
    const stub = stubPostgresQuery((sql) => {
      if (sql.includes("WHERE id = $1")) {
        return { rows: [RX_ROW] };
      }
      return { rows: [] };
    });

    try {
      const repo = new PrescriptionRepository();
      const found = await repo.findById("rx-uuid-1");
      assertEquals(found?.id, "rx-uuid-1");
      assertEquals(stub.captured[0].params, ["rx-uuid-1"]);
    } finally {
      stub.restore();
    }

    const emptyStub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PrescriptionRepository();
      const missing = await repo.findById("missing");
      assertEquals(missing, null);
    } finally {
      emptyStub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "listForPatient — orders by created_at DESC and respects limit",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [RX_ROW] }));

    try {
      const repo = new PrescriptionRepository();
      await repo.listForPatient("patient-uuid-1", 25);

      const call = stub.captured[0];
      assertEquals(call.sql.includes("ORDER BY created_at DESC"), true);
      assertEquals(call.params, ["patient-uuid-1", 25]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "updateStatus — sets status and returns row, or null if not found",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...RX_ROW, status: "signed" }],
    }));

    try {
      const repo = new PrescriptionRepository();
      const updated = await repo.updateStatus("rx-uuid-1", "signed");
      assertEquals(updated?.status, "signed");

      const call = stub.captured[0];
      assertEquals(call.sql.includes("UPDATE prescriptions"), true);
      assertEquals(call.params, ["rx-uuid-1", "signed"]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "addItem — defaults substitution_allowed=true and is_controlled_or_secured=false",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [ITEM_ROW] }));

    try {
      const repo = new PrescriptionRepository();
      const item = await repo.addItem({
        prescriptionId: "rx-uuid-1",
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP",
        medicationName: "Amoxicillin 500mg",
        prescribedQuantity: 60,
        unit: "capsule",
      });

      assertEquals(item.medicationName, "Amoxicillin 500mg");
      assertEquals(item.substitutionAllowed, true);
      assertEquals(item.isControlledOrSecured, false);

      const params = stub.captured[0].params;
      // substitution_allowed default (index 15) and is_controlled_or_secured default (index 17)
      assertEquals(params[15], true);
      assertEquals(params[17], false);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "addItem — passes explicit flags through",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...ITEM_ROW,
        substitution_allowed: false,
        is_controlled_or_secured: true,
      }],
    }));

    try {
      const repo = new PrescriptionRepository();
      const item = await repo.addItem({
        prescriptionId: "rx-uuid-1",
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP",
        medicationName: "Morphine 10mg",
        prescribedQuantity: 10,
        unit: "tablet",
        substitutionAllowed: false,
        isControlledOrSecured: true,
      });

      assertEquals(item.substitutionAllowed, false);
      assertEquals(item.isControlledOrSecured, true);
      assertEquals(stub.captured[0].params[15], false);
      assertEquals(stub.captured[0].params[17], true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "listItems — orders by created_at ASC (prescription line order)",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [ITEM_ROW] }));

    try {
      const repo = new PrescriptionRepository();
      await repo.listItems("rx-uuid-1");
      assertEquals(stub.captured[0].sql.includes("ORDER BY created_at ASC"), true);
      assertEquals(stub.captured[0].params, ["rx-uuid-1"]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "upsertFulfilmentStatus — uses ON CONFLICT (prescription_item_id) DO UPDATE",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [FULFILMENT_ROW] }));

    try {
      const repo = new PrescriptionRepository();
      const ful = await repo.upsertFulfilmentStatus({
        prescriptionItemId: "item-uuid-1",
        fulfilledQuantity: 30,
        remainingQuantity: 30,
        status: "partially_dispensed",
        lastOrderId: "order-uuid-1",
      });

      assertEquals(ful.status, "partially_dispensed");
      assertEquals(ful.fulfilledQuantity, 30);
      assertEquals(ful.remainingQuantity, 30);

      const call = stub.captured[0];
      assertEquals(
        call.sql.includes("ON CONFLICT (prescription_item_id)"),
        true,
      );
      assertEquals(call.sql.includes("DO UPDATE"), true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "findFulfilmentForItem — null when no row exists",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const repo = new PrescriptionRepository();
      const ful = await repo.findFulfilmentForItem("missing-item");
      assertEquals(ful, null);
      assertEquals(stub.captured[0].params, ["missing-item"]);
    } finally {
      stub.restore();
    }
  },
});
