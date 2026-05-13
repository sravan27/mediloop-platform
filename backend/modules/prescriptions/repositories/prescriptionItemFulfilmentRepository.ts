import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  PrescriptionItemFulfilmentStatus,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `prescription_item_fulfilment_status`
 * (migration_061). One row per prescription_item; this PR only
 * touches `status` and `last_order_id`. `fulfilled_quantity` and
 * `remaining_quantity` stay at their initial values until actual
 * dispense lands in a future PR — "selected" ≠ "dispensed".
 *
 * The UPSERT is idempotent: re-assembling the basket overwrites the
 * status the prior assemble set. We do NOT downgrade `selected` to
 * `pending` automatically — if the pharmacist changes their mind
 * (e.g. previously generic, now exact) the new line still has
 * status `selected` so the row's value remains correct.
 *
 * The seed migration creates rows with `status='pending'`, but the
 * repository does not assume rows exist — the assembly service may
 * be called on prescriptions whose seed rows were never inserted
 * (in which case the seed happens elsewhere). To stay defensive,
 * `upsertForAssembly` uses `ON CONFLICT DO UPDATE`.
 */
export class PrescriptionItemFulfilmentRepository {
  /**
   * UPSERT the fulfilment row. The UNIQUE constraint on
   * `prescription_item_id` (migration_061) drives the ON CONFLICT
   * target.
   *
   * `remainingQuantity` is left at the caller-supplied value on
   * INSERT (typically the prescription line's prescribed qty). On
   * UPDATE we don't touch it — that column is reserved for actual
   * dispense accounting in a later PR.
   */
  async upsertForAssembly(
    input: {
      prescriptionItemId: string;
      remainingQuantityOnInsert: number;
      status: PrescriptionItemFulfilmentStatus;
      lastOrderId: string;
    },
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `INSERT INTO prescription_item_fulfilment_status (
         prescription_item_id,
         fulfilled_quantity,
         remaining_quantity,
         status,
         last_order_id
       )
       VALUES ($1, 0, $2, $3, $4)
       ON CONFLICT (prescription_item_id) DO UPDATE
         SET status        = EXCLUDED.status,
             last_order_id = EXCLUDED.last_order_id`,
      [
        input.prescriptionItemId,
        input.remainingQuantityOnInsert,
        input.status,
        input.lastOrderId,
      ],
    );
  }

  async findByPrescriptionItemIds(
    prescriptionItemIds: ReadonlyArray<string>,
  ): Promise<Map<string, { status: PrescriptionItemFulfilmentStatus; lastOrderId: string | null }>> {
    const out = new Map<
      string,
      { status: PrescriptionItemFulfilmentStatus; lastOrderId: string | null }
    >();
    if (prescriptionItemIds.length === 0) return out;

    const placeholders = prescriptionItemIds
      .map((_, i) => `$${i + 1}`)
      .join(", ");
    const { rows } = await postgresService.query(
      `SELECT prescription_item_id::text AS prescription_item_id,
              status,
              last_order_id::text         AS last_order_id
         FROM prescription_item_fulfilment_status
        WHERE prescription_item_id IN (${placeholders})`,
      prescriptionItemIds as unknown as unknown[],
    );
    for (const row of rows as Record<string, unknown>[]) {
      out.set(String(row.prescription_item_id), {
        status: String(row.status) as PrescriptionItemFulfilmentStatus,
        lastOrderId: row.last_order_id == null
          ? null
          : String(row.last_order_id),
      });
    }
    return out;
  }
}

export const prescriptionItemFulfilmentRepository =
  new PrescriptionItemFulfilmentRepository();
