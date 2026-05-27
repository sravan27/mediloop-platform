import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  AddPrescriptionItemInput,
  CountryCode,
  CreatePrescriptionDraftInput,
  MedicationCodeSystem,
  OfficialSystemStatus,
  PrescriberType,
  Prescription,
  PrescriptionItem,
  PrescriptionItemFulfilment,
  PrescriptionItemFulfilmentStatus,
  PrescriptionRecurrenceType,
  PrescriptionStatus,
  PrescriptionType,
  SecurePrescriptionControlStatus,
  UpdatePrescriptionDraftPatch,
  UpdatePrescriptionItemPatch,
} from "../types/index.ts";
import { deserializeStructuredDosage } from "../dosage/structuredDosage.ts";
import { jurisdictionFromCountryCode } from "../services/jurisdictionHints.ts";

/**
 * Either an explicit transactional runner or the default service singleton
 * (`postgresService` itself satisfies the `query()` signature).
 */
type Querier = Pick<QueryRunner, "query">;

/**
 * Thin data-access layer for `prescriptions` + `prescription_items` +
 * `prescription_item_fulfilment_status`.
 *
 * Stays infrastructural — no business rules, no audit, no domain events.
 * Those belong in `PrescriptionService` (later PR), which will compose this
 * repository with the OutboxRepository inside a transaction.
 */
export class PrescriptionRepository {
  /**
   * Insert a draft prescription. Accepts an optional `runner` so the caller
   * can include this write in a larger transaction (Phase 2 PR 3).
   */
  async createDraft(
    input: CreatePrescriptionDraftInput,
    runner: Querier = postgresService,
  ): Promise<Prescription> {
    const jurisdiction = jurisdictionFromCountryCode(input.countryCode);

    const { rows } = await runner.query(
      `INSERT INTO prescriptions (
         country_code,
         jurisdiction,
         patient_id,
         animal_id,
         prescriber_user_id,
         professional_tenant_id,
         created_by_membership_id,
         prescriber_type,
         prescription_type,
         recurrence_type,
         clinical_context
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${PRESCRIPTION_COLUMNS}`,
      [
        input.countryCode,
        jurisdiction,
        input.patientId,
        input.animalId ?? null,
        input.prescriberUserId,
        input.professionalTenantId,
        input.createdByMembershipId ?? null,
        input.prescriberType,
        input.prescriptionType,
        input.recurrenceType,
        input.clinicalContext ?? null,
      ],
    );
    return rowToPrescription(rows[0] as Record<string, unknown>);
  }

  async findById(id: string): Promise<Prescription | null> {
    const { rows } = await postgresService.query(
      `SELECT ${PRESCRIPTION_COLUMNS}
         FROM prescriptions
        WHERE id = $1
        LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToPrescription(rows[0] as Record<string, unknown>);
  }

  async listForPatient(patientId: string, limit = 50): Promise<Prescription[]> {
    const { rows } = await postgresService.query(
      `SELECT ${PRESCRIPTION_COLUMNS}
         FROM prescriptions
        WHERE patient_id = $1
        ORDER BY created_at DESC
        LIMIT $2`,
      [patientId, limit],
    );
    return (rows as Record<string, unknown>[]).map(rowToPrescription);
  }

  async listForProfessionalTenant(
    tenantId: string,
    limit = 50,
  ): Promise<Prescription[]> {
    const { rows } = await postgresService.query(
      `SELECT ${PRESCRIPTION_COLUMNS}
         FROM prescriptions
        WHERE professional_tenant_id = $1
        ORDER BY created_at DESC
        LIMIT $2`,
      [tenantId, limit],
    );
    return (rows as Record<string, unknown>[]).map(rowToPrescription);
  }

  /**
   * Scoped listing used by `GET /api/prescriptions` (Phase 2 PR 4).
   *
   * Hard-coded to the cursor-paginated ordering `(created_at DESC, id DESC)`
   * — stable across rows with the same `created_at`, and indexable by
   * `idx_prescriptions_professional_tenant (professional_tenant_id, created_at
   * DESC)` / `idx_prescriptions_patient (patient_id, created_at DESC)`.
   *
   * Optional filters:
   *   - `status` — single value (multi-value filtering is intentionally
   *     out of scope for v1).
   *   - `createdAfter` / `createdBefore` — ISO timestamps.
   *   - `cursor` — `(createdAt, id)` pair from a previous page.
   *
   * The patient scope ALSO applies a server-side visibility filter so
   * pre-share statuses and cancelled-from-draft rows can never leak.
   * That filter lives here (not in the service) so it's expressed once,
   * in SQL, where the WHERE clause is.
   */
  async listScoped(
    scope:
      | { kind: "prescriber"; tenantId: string }
      | { kind: "patient"; userId: string },
    options: {
      limit: number;
      cursor?: { createdAt: string; id: string } | null;
      status?: PrescriptionStatus | null;
      createdAfter?: string | null;
      createdBefore?: string | null;
    },
  ): Promise<Prescription[]> {
    const params: unknown[] = [];
    const where: string[] = [];

    const pushParam = (value: unknown): string => {
      params.push(value);
      return `$${params.length}`;
    };

    if (scope.kind === "prescriber") {
      where.push(`professional_tenant_id = ${pushParam(scope.tenantId)}`);
    } else {
      where.push(`patient_id = ${pushParam(scope.userId)}`);
      // Mirror of `isPatientVisibleStatus` in visibility.ts — kept in
      // sync so post-load + SQL-load checks agree.
      where.push(
        `status NOT IN ('draft', 'clinically_validated')`,
      );
      where.push(`(status <> 'cancelled' OR signed_at IS NOT NULL)`);
    }

    if (options.status) {
      where.push(`status = ${pushParam(options.status)}`);
    }
    if (options.createdAfter) {
      where.push(`created_at >= ${pushParam(options.createdAfter)}::timestamptz`);
    }
    if (options.createdBefore) {
      where.push(`created_at <= ${pushParam(options.createdBefore)}::timestamptz`);
    }

    if (options.cursor) {
      const cAt = pushParam(options.cursor.createdAt);
      const cId = pushParam(options.cursor.id);
      // Row-value comparison: strictly less than the cursor row in
      // (created_at, id) DESC order. Postgres optimises this against the
      // composite-friendly btree on (tenant/patient, created_at DESC).
      where.push(
        `(created_at, id) < (${cAt}::timestamptz, ${cId}::uuid)`,
      );
    }

    const limit = pushParam(options.limit);

    const sql = `
      SELECT ${PRESCRIPTION_COLUMNS}
        FROM prescriptions
       WHERE ${where.join("\n         AND ")}
       ORDER BY created_at DESC, id DESC
       LIMIT ${limit}
    `;

    const { rows } = await postgresService.query(sql, params);
    return (rows as Record<string, unknown>[]).map(rowToPrescription);
  }

  async updateStatus(
    id: string,
    status: PrescriptionStatus,
  ): Promise<Prescription | null> {
    const { rows } = await postgresService.query(
      `UPDATE prescriptions
          SET status = $2
        WHERE id = $1
        RETURNING ${PRESCRIPTION_COLUMNS}`,
      [id, status],
    );
    if (rows.length === 0) return null;
    return rowToPrescription(rows[0] as Record<string, unknown>);
  }

  /**
   * Guarded status transition used by Phase 2 PR 2 (clinical validation
   * + signing). Atomic on its own thanks to the `WHERE status = $expected`
   * clause — two concurrent `validate` requests on the same draft will
   * see exactly one row updated and the other zero. Callers must treat
   * `null` as "row not in expected status" (the caller knows whether
   * that means 404 or 409 based on whether a `findById` also returns
   * null).
   *
   * The `runner` argument lets the service compose this transition with
   * its audit-log + outbox writes in a single transaction so the row
   * flip + event-publishing are all-or-nothing.
   *
   * `extra` is an optional patch applied in the same UPDATE — used by
   * `markSigned` to set `signed_at` atomically with the status flip.
   */
  async transitionStatus(
    id: string,
    expected: PrescriptionStatus,
    next: PrescriptionStatus,
    extra: { signedAt?: string | null } = {},
    runner: Querier = postgresService,
  ): Promise<Prescription | null> {
    const sets = ["status = $3"];
    const params: unknown[] = [id, expected, next];
    if (extra.signedAt !== undefined) {
      params.push(extra.signedAt);
      sets.push(`signed_at = $${params.length}`);
    }

    const { rows } = await runner.query(
      `UPDATE prescriptions
          SET ${sets.join(", ")}
        WHERE id = $1
          AND status = $2
        RETURNING ${PRESCRIPTION_COLUMNS}`,
      params,
    );
    if (rows.length === 0) return null;
    return rowToPrescription(rows[0] as Record<string, unknown>);
  }

  async markValidated(
    id: string,
    runner: Querier = postgresService,
  ): Promise<Prescription | null> {
    return this.transitionStatus(
      id,
      "draft",
      "clinically_validated",
      {},
      runner,
    );
  }

  async markSigned(
    id: string,
    signedAt: string,
    runner: Querier = postgresService,
  ): Promise<Prescription | null> {
    return this.transitionStatus(
      id,
      "clinically_validated",
      "signed",
      { signedAt },
      runner,
    );
  }

  /**
   * Guarded `signed → sent_to_pharmacy` transition used by Phase 2 PR 3
   * when a pharmacy accepts an inbox row. Atomic with the inbox-row
   * accept write via the supplied `runner`.
   *
   * Returns `null` if no row matches (`signed`) — caller surfaces as
   * 409 `concurrent_status_change`.
   */
  async markSentToPharmacy(
    id: string,
    runner: Querier = postgresService,
  ): Promise<Prescription | null> {
    return this.transitionStatus(
      id,
      "signed",
      "sent_to_pharmacy",
      {},
      runner,
    );
  }

  async markMediloopSecured(
    id: string,
    input: {
      jurisdiction: string;
      officialSubmissionStatus: string;
    },
    runner: Querier = postgresService,
  ): Promise<Prescription | null> {
    const { rows } = await runner.query(
      `UPDATE prescriptions
          SET prescription_security_level = 'mediloop_secured',
              jurisdiction = $2,
              official_submission_status = $3
        WHERE id = $1
          AND status = 'signed'
        RETURNING ${PRESCRIPTION_COLUMNS}`,
      [id, input.jurisdiction, input.officialSubmissionStatus],
    );
    if (rows.length === 0) return null;
    return rowToPrescription(rows[0] as Record<string, unknown>);
  }

  /**
   * Flexible partial update. The service is responsible for whitelisting
   * which fields a given caller may patch (and for state guards like
   * "draft only"). This method just translates the patch dictionary into
   * a single dynamic UPDATE so we avoid one-roundtrip-per-column.
   *
   * Unknown / undefined patch keys are skipped. Empty patches return the
   * current row unchanged (no-op UPDATE).
   */
  async updateDraft(
    id: string,
    patch: UpdatePrescriptionDraftPatch,
  ): Promise<Prescription | null> {
    const sets: string[] = [];
    const params: unknown[] = [id];

    const pushSet = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    if (patch.clinicalContext !== undefined) {
      pushSet("clinical_context", patch.clinicalContext);
    }
    if (patch.expiresAt !== undefined) {
      pushSet("expires_at", patch.expiresAt);
    }
    if (patch.prescriptionType !== undefined) {
      pushSet("prescription_type", patch.prescriptionType);
    }
    if (patch.recurrenceType !== undefined) {
      pushSet("recurrence_type", patch.recurrenceType);
    }
    if (patch.cancellationReason !== undefined) {
      pushSet("cancellation_reason", patch.cancellationReason);
    }
    if (patch.cancelledAt !== undefined) {
      pushSet("cancelled_at", patch.cancelledAt);
    }
    if (patch.status !== undefined) {
      pushSet("status", patch.status);
    }

    if (sets.length === 0) {
      return this.findById(id);
    }

    const { rows } = await postgresService.query(
      `UPDATE prescriptions
          SET ${sets.join(", ")}
        WHERE id = $1
        RETURNING ${PRESCRIPTION_COLUMNS}`,
      params,
    );
    if (rows.length === 0) return null;
    return rowToPrescription(rows[0] as Record<string, unknown>);
  }

  // ---------------------------------------------------------------------------
  // Items
  // ---------------------------------------------------------------------------

  async addItem(input: AddPrescriptionItemInput): Promise<PrescriptionItem> {
    const { rows } = await postgresService.query(
      `INSERT INTO prescription_items (
         prescription_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         dosage_form,
         strength,
         prescribed_quantity,
         unit,
         box_size,
         dose_amount,
         dose_unit,
         frequency_per_day,
         duration_days,
         route,
         substitution_allowed,
         generic_group_code,
         is_controlled_or_secured,
         instructions,
         structured_dosage
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
       RETURNING ${PRESCRIPTION_ITEM_COLUMNS}`,
      [
        input.prescriptionId,
        input.medicationCode,
        input.medicationCodeSystem,
        input.medicationName,
        input.activeSubstance ?? null,
        input.dosageForm ?? null,
        input.strength ?? null,
        input.prescribedQuantity,
        input.unit,
        input.boxSize ?? null,
        input.doseAmount ?? null,
        input.doseUnit ?? null,
        input.frequencyPerDay ?? null,
        input.durationDays ?? null,
        input.route ?? null,
        input.substitutionAllowed ?? true,
        input.genericGroupCode ?? null,
        input.isControlledOrSecured ?? false,
        input.instructions ?? null,
        input.structuredDosage == null
          ? null
          : JSON.stringify(input.structuredDosage),
      ],
    );
    return rowToPrescriptionItem(rows[0] as Record<string, unknown>);
  }

  async updateItem(
    itemId: string,
    prescriptionId: string,
    patch: UpdatePrescriptionItemPatch,
  ): Promise<PrescriptionItem | null> {
    const sets: string[] = [];
    const params: unknown[] = [itemId, prescriptionId];

    const pushSet = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    if (patch.prescribedQuantity !== undefined) {
      pushSet("prescribed_quantity", patch.prescribedQuantity);
    }
    if (patch.unit !== undefined) {
      pushSet("unit", patch.unit);
    }
    if (patch.doseAmount !== undefined) {
      pushSet("dose_amount", patch.doseAmount);
    }
    if (patch.doseUnit !== undefined) {
      pushSet("dose_unit", patch.doseUnit);
    }
    if (patch.frequencyPerDay !== undefined) {
      pushSet("frequency_per_day", patch.frequencyPerDay);
    }
    if (patch.durationDays !== undefined) {
      pushSet("duration_days", patch.durationDays);
    }
    if (patch.route !== undefined) {
      pushSet("route", patch.route);
    }
    if (patch.instructions !== undefined) {
      pushSet("instructions", patch.instructions);
    }
    if (patch.structuredDosage !== undefined) {
      pushSet(
        "structured_dosage",
        patch.structuredDosage == null
          ? null
          : JSON.stringify(patch.structuredDosage),
      );
    }

    if (sets.length === 0) {
      return this.findItemById(itemId);
    }

    const { rows } = await postgresService.query(
      `UPDATE prescription_items
          SET ${sets.join(", ")}
        WHERE id = $1
          AND prescription_id = $2
        RETURNING ${PRESCRIPTION_ITEM_COLUMNS}`,
      params,
    );
    if (rows.length === 0) return null;
    return rowToPrescriptionItem(rows[0] as Record<string, unknown>);
  }

  async listItems(prescriptionId: string): Promise<PrescriptionItem[]> {
    const { rows } = await postgresService.query(
      `SELECT ${PRESCRIPTION_ITEM_COLUMNS}
         FROM prescription_items
        WHERE prescription_id = $1
        ORDER BY created_at ASC`,
      [prescriptionId],
    );
    return (rows as Record<string, unknown>[]).map(rowToPrescriptionItem);
  }

  async findItemById(itemId: string): Promise<PrescriptionItem | null> {
    const { rows } = await postgresService.query(
      `SELECT ${PRESCRIPTION_ITEM_COLUMNS}
         FROM prescription_items
        WHERE id = $1
        LIMIT 1`,
      [itemId],
    );
    if (rows.length === 0) return null;
    return rowToPrescriptionItem(rows[0] as Record<string, unknown>);
  }

  async deleteItem(itemId: string): Promise<void> {
    await postgresService.query(
      `DELETE FROM prescription_items WHERE id = $1`,
      [itemId],
    );
  }

  // ---------------------------------------------------------------------------
  // Fulfilment status (one row per item, lazy-created on first dispense)
  // ---------------------------------------------------------------------------

  async upsertFulfilmentStatus(input: {
    prescriptionItemId: string;
    fulfilledQuantity: number;
    remainingQuantity: number;
    status: PrescriptionItemFulfilmentStatus;
    lastOrderId?: string | null;
  }): Promise<PrescriptionItemFulfilment> {
    const { rows } = await postgresService.query(
      `INSERT INTO prescription_item_fulfilment_status (
         prescription_item_id,
         fulfilled_quantity,
         remaining_quantity,
         status,
         last_order_id
       )
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (prescription_item_id)
       DO UPDATE SET
         fulfilled_quantity = EXCLUDED.fulfilled_quantity,
         remaining_quantity = EXCLUDED.remaining_quantity,
         status             = EXCLUDED.status,
         last_order_id      = EXCLUDED.last_order_id
       RETURNING ${FULFILMENT_COLUMNS}`,
      [
        input.prescriptionItemId,
        input.fulfilledQuantity,
        input.remainingQuantity,
        input.status,
        input.lastOrderId ?? null,
      ],
    );
    return rowToFulfilment(rows[0] as Record<string, unknown>);
  }

  async findFulfilmentForItem(
    prescriptionItemId: string,
  ): Promise<PrescriptionItemFulfilment | null> {
    const { rows } = await postgresService.query(
      `SELECT ${FULFILMENT_COLUMNS}
         FROM prescription_item_fulfilment_status
        WHERE prescription_item_id = $1
        LIMIT 1`,
      [prescriptionItemId],
    );
    if (rows.length === 0) return null;
    return rowToFulfilment(rows[0] as Record<string, unknown>);
  }
}

const PRESCRIPTION_COLUMNS = `
  id::text                                 AS id,
  country_code,
  patient_id::text                         AS patient_id,
  animal_id::text                          AS animal_id,
  prescriber_user_id::text                 AS prescriber_user_id,
  professional_tenant_id::text             AS professional_tenant_id,
  created_by_membership_id::text           AS created_by_membership_id,
  prescriber_type,
  prescription_type,
  recurrence_type,
  status,
  secure_control_status,
  official_system_status,
  prescription_security_level,
  jurisdiction,
  official_submission_status,
  clinical_context,
  official_prescription_id,
  official_prescription_qr_payload_ref,
  signed_document_file_id::text            AS signed_document_file_id,
  expires_at,
  signed_at,
  cancelled_at,
  cancellation_reason,
  created_at,
  updated_at
`;

const PRESCRIPTION_ITEM_COLUMNS = `
  id::text                AS id,
  prescription_id::text   AS prescription_id,
  medication_code,
  medication_code_system,
  medication_name,
  active_substance,
  dosage_form,
  strength,
  prescribed_quantity,
  unit,
  box_size,
  dose_amount,
  dose_unit,
  frequency_per_day,
  duration_days,
  route,
  substitution_allowed,
  generic_group_code,
  is_controlled_or_secured,
  instructions,
  structured_dosage,
  created_at
`;

const FULFILMENT_COLUMNS = `
  id::text                       AS id,
  prescription_item_id::text     AS prescription_item_id,
  fulfilled_quantity,
  remaining_quantity,
  status,
  last_order_id::text            AS last_order_id,
  created_at,
  updated_at
`;

function rowToPrescription(row: Record<string, unknown>): Prescription {
  return {
    id: String(row.id),
    countryCode: row.country_code as CountryCode,
    patientId: String(row.patient_id),
    animalId: row.animal_id == null ? null : String(row.animal_id),
    prescriberUserId: String(row.prescriber_user_id),
    professionalTenantId: String(row.professional_tenant_id),
    createdByMembershipId:
      row.created_by_membership_id == null
        ? null
        : String(row.created_by_membership_id),
    prescriberType: row.prescriber_type as PrescriberType,
    prescriptionType: row.prescription_type as PrescriptionType,
    recurrenceType: row.recurrence_type as PrescriptionRecurrenceType,
    status: row.status as PrescriptionStatus,
    secureControlStatus: row.secure_control_status as SecurePrescriptionControlStatus,
    officialSystemStatus: row.official_system_status as OfficialSystemStatus,
    prescriptionSecurityLevel:
      (row.prescription_security_level ?? "internal") as Prescription["prescriptionSecurityLevel"],
    jurisdiction: (row.jurisdiction ?? row.country_code ?? "EU_OTHER") as Prescription["jurisdiction"],
    officialSubmissionStatus:
      (row.official_submission_status ?? "not_applicable") as Prescription["officialSubmissionStatus"],
    clinicalContext: row.clinical_context == null ? null : String(row.clinical_context),
    officialPrescriptionId:
      row.official_prescription_id == null ? null : String(row.official_prescription_id),
    officialPrescriptionQrPayloadRef:
      row.official_prescription_qr_payload_ref == null
        ? null
        : String(row.official_prescription_qr_payload_ref),
    signedDocumentFileId:
      row.signed_document_file_id == null ? null : String(row.signed_document_file_id),
    expiresAt: toIso(row.expires_at),
    signedAt: toIso(row.signed_at),
    cancelledAt: toIso(row.cancelled_at),
    cancellationReason:
      row.cancellation_reason == null ? null : String(row.cancellation_reason),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

function rowToPrescriptionItem(row: Record<string, unknown>): PrescriptionItem {
  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    medicationCode: String(row.medication_code),
    medicationCodeSystem: row.medication_code_system as MedicationCodeSystem,
    medicationName: String(row.medication_name),
    activeSubstance: row.active_substance == null ? null : String(row.active_substance),
    dosageForm: row.dosage_form == null ? null : String(row.dosage_form),
    strength: row.strength == null ? null : String(row.strength),
    prescribedQuantity: Number(row.prescribed_quantity),
    unit: String(row.unit),
    boxSize: row.box_size == null ? null : Number(row.box_size),
    doseAmount: row.dose_amount == null ? null : Number(row.dose_amount),
    doseUnit: row.dose_unit == null ? null : String(row.dose_unit),
    frequencyPerDay: row.frequency_per_day == null ? null : Number(row.frequency_per_day),
    durationDays: row.duration_days == null ? null : Number(row.duration_days),
    route: row.route == null ? null : String(row.route),
    substitutionAllowed: Boolean(row.substitution_allowed),
    genericGroupCode: row.generic_group_code == null ? null : String(row.generic_group_code),
    isControlledOrSecured: Boolean(row.is_controlled_or_secured),
    instructions: row.instructions == null ? null : String(row.instructions),
    structuredDosage: deserializeStructuredDosage(row.structured_dosage),
    createdAt: toIso(row.created_at) ?? "",
  };
}

function rowToFulfilment(row: Record<string, unknown>): PrescriptionItemFulfilment {
  return {
    id: String(row.id),
    prescriptionItemId: String(row.prescription_item_id),
    fulfilledQuantity: Number(row.fulfilled_quantity),
    remainingQuantity: Number(row.remaining_quantity),
    status: row.status as PrescriptionItemFulfilmentStatus,
    lastOrderId: row.last_order_id == null ? null : String(row.last_order_id),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

function toIso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export const prescriptionRepository = new PrescriptionRepository();
