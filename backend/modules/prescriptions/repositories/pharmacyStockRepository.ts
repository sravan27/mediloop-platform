import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import { OPEN_SUPPLIER_ORDER_STATUSES_FOR_STOCK } from "../types/statuses.ts";
import type {
  MedicationAvailabilityStatus,
  MedicationCodeSystem,
  PharmacyStockItem,
  PharmacyStockListItem,
} from "../types/index.ts";

const OPEN_SUPPLIER_ORDER_STATUS_SQL = OPEN_SUPPLIER_ORDER_STATUSES_FOR_STOCK
  .map((s) => `'${s}'`)
  .join(", ");

export interface PharmacyStockInventoryFilters {
  search?: string | null;
  availabilityStatus?: MedicationAvailabilityStatus | null;
  lowStockOnly?: boolean;
  underOrderOnly?: boolean;
  discontinuedOnly?: boolean;
  sortBy?: PharmacyStockInventorySortKey;
  sortDir?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export type PharmacyStockInventorySortKey = "low_stock" | "name" | "updated";

const EXPIRY_WARNING_DAYS = 30;

export interface PharmacyStockInventoryOverview {
  totalStockItems: number;
  lowStockCount: number;
  expiringSoonCount: number;
  linkedToDatabankCount: number;
}

type Querier = Pick<QueryRunner, "query">;

/**
 * Read-only data-access for `pharmacy_stock_items` and the
 * supplier-order backlog. Used by `PharmacyPreparationService` to
 * compute live availability for a prescription line.
 *
 * Three methods, all bulk-by-medication-code (a single prescription
 * line maps to one (code, codeSystem) pair, but the typical scan is
 * "all lines on this prescription at once"):
 *
 *   1. findExactByMedicationCodes   - one stock row per matching (code,
 *      codeSystem) pair; sums quantity across batches.
 *   2. findGenericAlternatives      - all stock rows in the same
 *      `generic_group_code` as the requested medications, minus
 *      the exact matches themselves.
 *   3. findPendingSupplierOrderCodes - set of (code, codeSystem) pairs
 *      that have at least one supplier order in flight (draft /
 *      submitted / partially_received).
 *
 * PR 4 added the read-only surface (no stock mutation during
 * preparation / basket assembly).
 *
 * PR 6a adds the write half — but only `reserveQuantity` and
 * `findExactInPharmacyForReservation`. The actual deduct-on-sold
 * pathway lives in PR 6b (webhook).
 */
export class PharmacyStockRepository {
  /**
   * Tenant-scoped inventory list for the pharmacy dashboard. SELECT-only;
   * reads `pharmacy_stock_items` (never `catalog_products`).
   */
  async findByIdForPharmacy(
    stockItemId: string,
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    const { rows } = await runner.query(
      `SELECT
         id::text                          AS id,
         pharmacy_tenant_id::text          AS pharmacy_tenant_id,
         medication_catalog_id::text       AS medication_catalog_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         generic_group_code,
         quantity_available,
         quantity_reserved,
         reorder_threshold,
         reorder_quantity,
         availability_status,
         supplier_reference,
         expiry_date,
         batch_number,
         unit_cost,
         sale_price,
         reimbursement_rate,
         created_at,
         updated_at
       FROM pharmacy_stock_items
       WHERE id = $1
         AND pharmacy_tenant_id = $2`,
      [stockItemId, pharmacyTenantId],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  /**
   * Apply a signed delta to `quantity_available`. Returns null when the row
   * is missing, tenant mismatches, or the result would be negative.
   */
  async adjustAvailableByDelta(
    stockItemId: string,
    pharmacyTenantId: string,
    quantityDelta: number,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    if (!Number.isFinite(quantityDelta) || quantityDelta === 0) return null;
    const { rows } = await runner.query(
      `UPDATE pharmacy_stock_items
          SET quantity_available = quantity_available + $3
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND quantity_available + $3 >= 0
        RETURNING
          id::text                          AS id,
          pharmacy_tenant_id::text          AS pharmacy_tenant_id,
          medication_code,
          medication_code_system,
          medication_name,
          active_substance,
          generic_group_code,
          quantity_available,
          quantity_reserved,
          reorder_threshold,
          reorder_quantity,
          availability_status,
          supplier_reference,
          expiry_date,
          batch_number,
          unit_cost,
          sale_price,
          reimbursement_rate,
          created_at,
          updated_at`,
      [stockItemId, pharmacyTenantId, quantityDelta],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  async countInventoryForPharmacy(
    pharmacyTenantId: string,
    filters: PharmacyStockInventoryFilters = {},
  ): Promise<number> {
    const { where, params } = buildInventoryWhereClause(pharmacyTenantId, filters);
    const { rows } = await postgresService.query(
      `SELECT COUNT(*)::text AS total
       FROM pharmacy_stock_items si
       WHERE ${where.join(" AND ")}`,
      params,
    );
    return Number((rows[0] as Record<string, unknown>).total ?? 0);
  }

  async listInventoryForPharmacy(
    pharmacyTenantId: string,
    filters: PharmacyStockInventoryFilters = {},
  ): Promise<PharmacyStockListItem[]> {
    const { where, params } = buildInventoryWhereClause(pharmacyTenantId, filters);

    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);
    params.push(limit, offset);

    const orderBy = buildInventoryOrderBy(filters.sortBy, filters.sortDir);

    const { rows } = await postgresService.query(
      `SELECT
         si.id,
         si.medication_catalog_id::text AS medication_catalog_id,
         si.medication_code,
         si.medication_code_system,
         si.medication_name,
         COALESCE(mc.normalized_display_name, mc.name) AS catalog_display_name,
         si.batch_number,
         si.quantity_available,
         si.quantity_reserved,
         si.reorder_threshold,
         si.availability_status,
         si.expiry_date,
         COALESCE(mc.prescription_required, false) AS prescription_required,
         COALESCE(mc.requires_secure_flow, false) AS secured_prescription_required,
         COALESCE(mc.is_controlled, false) AS controlled_substance_flag,
         (
           si.availability_status NOT IN (
             'not_stocked_anymore', 'controlled_stock_requires_validation'
           )
           AND (
             mc.id IS NULL
             OR (
               COALESCE(mc.is_marketplace_eligible, false) = true
               AND mc.marketplace_block_reason IS NULL
             )
           )
         ) AS is_marketplace_eligible,
         COALESCE(mc.is_parapharmacy, false) AS is_parapharmacy,
         EXISTS (
           SELECT 1 FROM pharmacy_marketplace_listings ml
           WHERE ml.stock_item_id = si.id
             AND ml.pharmacy_tenant_id = si.pharmacy_tenant_id
         ) AS has_marketplace_listing,
         lm.last_movement_at,
         pending.has_pending_supplier_order,
         pending.expected_restock_date
       FROM pharmacy_stock_items si
       LEFT JOIN medication_catalog mc ON mc.id = si.medication_catalog_id
       LEFT JOIN LATERAL (
         SELECT MAX(sm.created_at) AS last_movement_at
         FROM stock_movements sm
         WHERE sm.stock_item_id = si.id
       ) lm ON true
       LEFT JOIN LATERAL (
         SELECT
           true AS has_pending_supplier_order,
           MIN(COALESCE(soi.expected_delivery_date, so.expected_delivery_date))
             AS expected_restock_date
         FROM supplier_order_items soi
         JOIN supplier_orders so ON so.id = soi.supplier_order_id
         WHERE so.pharmacy_tenant_id = si.pharmacy_tenant_id
           AND soi.medication_code = si.medication_code
           AND soi.medication_code_system = si.medication_code_system
           AND so.status IN (${OPEN_SUPPLIER_ORDER_STATUS_SQL})
           AND soi.quantity_received < soi.quantity_ordered
       ) pending ON true
       WHERE ${where.join(" AND ")}
       ORDER BY ${orderBy}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    return (rows as Record<string, unknown>[]).map(rowToStockListItem);
  }

  /**
   * Aggregates stock rows for each requested (code, codeSystem) pair
   * down to one logical row per medication. We sum `quantity_available`
   * across batches because a prescription line doesn't care which
   * batch fulfils it; the most-recent updated row's metadata is
   * surfaced for `availability_status` / `expiry_date` / `unit_cost`.
   *
   * `quantity_available` already excludes `quantity_reserved` at the
   * column-level definition — we expose the raw `quantity_available`
   * directly because PR 4 doesn't reserve anything yet.
   *
   * Empty / unknown medications return no rows; the caller surfaces
   * those as `out_of_stock` (or `under_order` if a supplier order is
   * pending).
   */
  async findExactByMedicationCodes(
    pharmacyTenantId: string,
    codes: ReadonlyArray<{
      code: string;
      codeSystem: MedicationCodeSystem;
    }>,
  ): Promise<PharmacyStockItem[]> {
    if (codes.length === 0) return [];

    // Build a `VALUES (...)` join: cleaner than a long IN with ROW.
    // Param order: tenantId, then pairs of (code, codeSystem).
    const params: unknown[] = [pharmacyTenantId];
    const tuples: string[] = [];
    for (const c of codes) {
      params.push(c.code);
      params.push(c.codeSystem);
      tuples.push(`($${params.length - 1}, $${params.length})`);
    }

    const { rows } = await postgresService.query(
      `WITH wanted(medication_code, medication_code_system) AS (
         VALUES ${tuples.join(", ")}
       ),
       agg AS (
         SELECT
           si.pharmacy_tenant_id,
           si.medication_code,
           si.medication_code_system,
           MAX(si.medication_name)             AS medication_name,
           MAX(si.active_substance)            AS active_substance,
           MAX(si.generic_group_code)          AS generic_group_code,
           SUM(si.quantity_available)::numeric AS quantity_available,
           SUM(si.quantity_reserved)::numeric  AS quantity_reserved,
           MAX(si.reorder_threshold)           AS reorder_threshold,
           MAX(si.reorder_quantity)            AS reorder_quantity,
           -- Worst-case wins for availability_status — if any batch is
           -- discontinued we surface that, else the most recent value.
           CASE
             WHEN bool_or(si.availability_status = 'not_stocked_anymore')
               THEN 'not_stocked_anymore'
             ELSE MAX(si.availability_status)
           END                                  AS availability_status,
           MIN(si.expiry_date)                  AS expiry_date,
           MIN(si.unit_cost)                    AS unit_cost,
           MIN(si.sale_price)                   AS sale_price,
           MIN(si.reimbursement_rate)           AS reimbursement_rate,
           MAX(si.created_at)                   AS created_at,
           MAX(si.updated_at)                   AS updated_at,
           -- A representative id; for PR 4 we don't pick a specific
           -- batch, so any of them works for the UI. Future PRs that
           -- reserve stock will resolve a concrete batch then.
           MAX(si.id::text)                     AS id
         FROM pharmacy_stock_items si
         JOIN wanted w
           ON w.medication_code        = si.medication_code
          AND w.medication_code_system = si.medication_code_system
         WHERE si.pharmacy_tenant_id = $1
         GROUP BY si.pharmacy_tenant_id, si.medication_code, si.medication_code_system
       )
       SELECT * FROM agg`,
      params,
    );

    return (rows as Record<string, unknown>[]).map(rowToStockItem);
  }

  /**
   * All in-stock rows whose `generic_group_code` matches one of the
   * requested medications' groups. We exclude rows whose (code,
   * codeSystem) is the exact one the prescriber wrote so the caller
   * doesn't get the same row back as an "alternative" to itself.
   *
   * `codes.length === 0` short-circuits to an empty array.
   */
  async findGenericAlternatives(
    pharmacyTenantId: string,
    exactCodes: ReadonlyArray<{
      code: string;
      codeSystem: MedicationCodeSystem;
      genericGroupCode: string | null;
    }>,
  ): Promise<PharmacyStockItem[]> {
    const codedGroups = exactCodes.filter(
      (c) => c.genericGroupCode != null && c.genericGroupCode.length > 0,
    );
    if (codedGroups.length === 0) return [];

    const params: unknown[] = [pharmacyTenantId];

    const groupPlaceholders: string[] = [];
    for (const c of codedGroups) {
      params.push(c.genericGroupCode);
      groupPlaceholders.push(`$${params.length}`);
    }

    const excludePairs: string[] = [];
    for (const c of codedGroups) {
      params.push(c.code);
      params.push(c.codeSystem);
      excludePairs.push(`($${params.length - 1}, $${params.length})`);
    }

    const { rows } = await postgresService.query(
      `WITH excluded(medication_code, medication_code_system) AS (
         VALUES ${excludePairs.join(", ")}
       )
       SELECT
         si.id::text                          AS id,
         si.pharmacy_tenant_id::text          AS pharmacy_tenant_id,
         si.medication_code,
         si.medication_code_system,
         si.medication_name,
         si.active_substance,
         si.generic_group_code,
         si.quantity_available,
         si.quantity_reserved,
         si.reorder_threshold,
         si.reorder_quantity,
         si.availability_status,
         si.expiry_date,
         si.unit_cost,
         si.sale_price,
         si.reimbursement_rate,
         si.created_at,
         si.updated_at
       FROM pharmacy_stock_items si
       WHERE si.pharmacy_tenant_id = $1
         AND si.generic_group_code IN (${groupPlaceholders.join(", ")})
         AND si.quantity_available > 0
         AND si.availability_status <> 'not_stocked_anymore'
         AND NOT EXISTS (
           SELECT 1 FROM excluded e
           WHERE e.medication_code        = si.medication_code
             AND e.medication_code_system = si.medication_code_system
         )
       ORDER BY si.quantity_available DESC, si.medication_name ASC`,
      params,
    );

    return (rows as Record<string, unknown>[]).map(rowToStockItem);
  }

  /**
   * Bulk-lookup pharmacy stock rows by id, scoped to the given
   * pharmacy_tenant. Used by `PharmacyOrderAssemblyService` to
   * validate generic stockItemIds before opening the assemble
   * transaction.
   *
   * Cross-pharmacy ids are silently dropped from the result Map
   * (NOT a 4xx — the validator surfaces them as
   * `stock_item_not_in_pharmacy`).
   */
  async findByIds(
    pharmacyTenantId: string,
    ids: ReadonlyArray<string>,
  ): Promise<Map<string, PharmacyStockItem>> {
    const out = new Map<string, PharmacyStockItem>();
    if (ids.length === 0) return out;

    const params: unknown[] = [pharmacyTenantId];
    const placeholders: string[] = [];
    for (const id of ids) {
      params.push(id);
      placeholders.push(`$${params.length}`);
    }

    const { rows } = await postgresService.query(
      `SELECT
         id::text                          AS id,
         pharmacy_tenant_id::text          AS pharmacy_tenant_id,
         medication_catalog_id::text       AS medication_catalog_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         generic_group_code,
         quantity_available,
         quantity_reserved,
         reorder_threshold,
         reorder_quantity,
         availability_status,
         expiry_date,
         unit_cost,
         sale_price,
         reimbursement_rate,
         created_at,
         updated_at
       FROM pharmacy_stock_items
       WHERE pharmacy_tenant_id = $1
         AND id IN (${placeholders.join(", ")})`,
      params,
    );
    for (const row of rows as Record<string, unknown>[]) {
      const mapped = rowToStockItem(row);
      out.set(mapped.id, mapped);
    }
    return out;
  }

  /**
   * Returns a `Set` of "code|codeSystem" keys for which at least one
   * supplier-order line is *in flight* (status in draft / submitted /
   * partially_received). Plus, for each in-flight code, the earliest
   * `expected_delivery_date` across its open lines (used by the
   * service to surface `expectedRestockDate`).
   *
   * Returning a Map keyed by "code|codeSystem" lets the service do
   * an O(1) lookup per prescription line.
   */
  async findPendingSupplierOrderInfo(
    pharmacyTenantId: string,
    codes: ReadonlyArray<{
      code: string;
      codeSystem: MedicationCodeSystem;
    }>,
  ): Promise<Map<string, { expectedRestockDate: string | null }>> {
    if (codes.length === 0) return new Map();

    const params: unknown[] = [pharmacyTenantId];
    const tuples: string[] = [];
    for (const c of codes) {
      params.push(c.code);
      params.push(c.codeSystem);
      tuples.push(`($${params.length - 1}, $${params.length})`);
    }

    const { rows } = await postgresService.query(
      `WITH wanted(medication_code, medication_code_system) AS (
         VALUES ${tuples.join(", ")}
       )
       SELECT
         soi.medication_code,
         soi.medication_code_system,
         MIN(COALESCE(soi.expected_delivery_date, so.expected_delivery_date))
           AS earliest_expected_delivery_date
       FROM supplier_order_items soi
       JOIN supplier_orders so ON so.id = soi.supplier_order_id
       JOIN wanted w
         ON w.medication_code        = soi.medication_code
        AND w.medication_code_system = soi.medication_code_system
       WHERE so.pharmacy_tenant_id = $1
         AND so.status IN (${OPEN_SUPPLIER_ORDER_STATUS_SQL})
         AND soi.quantity_received < soi.quantity_ordered
       GROUP BY soi.medication_code, soi.medication_code_system`,
      params,
    );

    const out = new Map<string, { expectedRestockDate: string | null }>();
    for (const row of rows as Record<string, unknown>[]) {
      const key = `${String(row.medication_code)}|${String(row.medication_code_system)}`;
      const date = row.earliest_expected_delivery_date;
      out.set(key, {
        expectedRestockDate: date == null
          ? null
          : date instanceof Date
          ? date.toISOString().slice(0, 10)
          : String(date),
      });
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // PR 6a — reservation surface (only mutation methods on stock during the
  // payment-request flow). Deduct-on-sold + release-on-failure live in PR 6b.
  // -------------------------------------------------------------------------

  /**
   * Atomically reserve `quantity` units of `stockItemId`. Implemented
   * as a single UPDATE guarded by `WHERE quantity_available >= $qty`
   * so the racer-loses semantics emerge from row-level locking in
   * the same statement.
   *
   * Returns the updated row on success, or `null` when:
   *   - the row does not exist
   *   - the row exists but `quantity_available < qty`
   *   - the row is in a different pharmacy_tenant
   *
   * The service can't tell those three apart from this method alone;
   * it pre-fetches the stock map and surfaces 409 insufficient_stock
   * regardless. This deliberate ambiguity keeps the SQL guard tight.
   */
  async reserveQuantity(
    stockItemId: string,
    pharmacyTenantId: string,
    quantity: number,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    if (!(quantity > 0)) return null;
    const { rows } = await runner.query(
      `UPDATE pharmacy_stock_items
          SET quantity_available = quantity_available - $3,
              quantity_reserved  = quantity_reserved  + $3
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND quantity_available >= $3
        RETURNING
          id::text                          AS id,
          pharmacy_tenant_id::text          AS pharmacy_tenant_id,
          medication_code,
          medication_code_system,
          medication_name,
          active_substance,
          generic_group_code,
          quantity_available,
          quantity_reserved,
          reorder_threshold,
          reorder_quantity,
          availability_status,
          expiry_date,
          unit_cost,
          sale_price,
          reimbursement_rate,
          created_at,
          updated_at`,
      [stockItemId, pharmacyTenantId, quantity],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  /**
   * Find a single batch that can fulfil an exact-medication line:
   * matches (medication_code, medication_code_system) inside the
   * given pharmacy, has at least `quantity` available, and picks
   * the batch with the most available stock first (don't fragment
   * small batches early).
   *
   * Used at lock-time to auto-assign an SKU for kind=exact basket
   * lines (PR #33's validator leaves `stock_item_id` NULL for them).
   * Returns null when no batch can satisfy the request — service
   * surfaces 409 no_stock_available.
   */
  /**
   * Primary stock batch for a medication code (highest available first).
   * Used when booking supplier receipts into inventory.
   */
  async findPrimaryStockItemByMedication(
    pharmacyTenantId: string,
    medicationCode: string,
    medicationCodeSystem: MedicationCodeSystem,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    const { rows } = await runner.query(
      `SELECT
         id::text                          AS id,
         pharmacy_tenant_id::text          AS pharmacy_tenant_id,
         medication_catalog_id::text       AS medication_catalog_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         generic_group_code,
         quantity_available,
         quantity_reserved,
         reorder_threshold,
         reorder_quantity,
         availability_status,
         supplier_reference,
         expiry_date,
         batch_number,
         unit_cost,
         sale_price,
         reimbursement_rate,
         created_at,
         updated_at
       FROM pharmacy_stock_items
       WHERE pharmacy_tenant_id = $1
         AND medication_code = $2
         AND medication_code_system = $3
         AND availability_status <> 'not_stocked_anymore'
       ORDER BY quantity_available DESC, updated_at DESC
       LIMIT 1`,
      [pharmacyTenantId, medicationCode, medicationCodeSystem],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  async findExactInPharmacyForReservation(
    pharmacyTenantId: string,
    medicationCode: string,
    medicationCodeSystem: MedicationCodeSystem,
    quantity: number,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    const { rows } = await runner.query(
      `SELECT
         id::text                          AS id,
         pharmacy_tenant_id::text          AS pharmacy_tenant_id,
         medication_catalog_id::text       AS medication_catalog_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         generic_group_code,
         quantity_available,
         quantity_reserved,
         reorder_threshold,
         reorder_quantity,
         availability_status,
         expiry_date,
         unit_cost,
         sale_price,
         reimbursement_rate,
         created_at,
         updated_at
       FROM pharmacy_stock_items
       WHERE pharmacy_tenant_id = $1
         AND medication_code = $2
         AND medication_code_system = $3
         AND quantity_available >= $4
       ORDER BY quantity_available DESC
       LIMIT 1`,
      [pharmacyTenantId, medicationCode, medicationCodeSystem, quantity],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  // --------------------------------------------------------------
  // PR 6b — webhook lifecycle: finalize OR release a reservation.
  //
  // Recap of how stock counters move along an order lifecycle:
  //
  //   assemble basket    -> no change (PR #33)
  //   lock for payment   -> available -= q ; reserved += q   (PR #34)
  //   PAYMENT SUCCESS    -> reserved -= q                    (PR 6b, here)
  //                         available stays as-is (was already
  //                         deducted at reserve time)
  //                         stock_movements row: kind=sold,
  //                         delta=0 (the inventory effect was
  //                         already booked at reservation; this
  //                         row is the audit-trail link between
  //                         the reservation and its terminal
  //                         outcome)
  //
  //   PAYMENT FAILED/    -> reserved -= q ; available += q   (PR 6b, here)
  //   EXPIRED               stock_movements row:
  //                         kind=reservation_released, delta=+q
  //
  // Both methods are guarded WHERE quantity_reserved >= $qty so
  // a double webhook delivery can't double-debit reserved.
  // --------------------------------------------------------------

  /**
   * Convert a reservation to a finalized dispense.
   *
   *   quantity_reserved -= qty
   *   quantity_available unchanged (was already debited at
   *                                  reserveQuantity time)
   *
   * Guarded WHERE quantity_reserved >= qty so a re-delivered
   * `checkout.session.completed` after a successful first
   * settlement returns null (no-op).
   */
  async finalizeReservation(
    stockItemId: string,
    pharmacyTenantId: string,
    quantity: number,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    if (!(quantity > 0)) return null;
    const { rows } = await runner.query(
      `UPDATE pharmacy_stock_items
          SET quantity_reserved  = quantity_reserved - $3
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND quantity_reserved >= $3
        RETURNING
          id::text                          AS id,
          pharmacy_tenant_id::text          AS pharmacy_tenant_id,
          medication_code,
          medication_code_system,
          medication_name,
          active_substance,
          generic_group_code,
          quantity_available,
          quantity_reserved,
          reorder_threshold,
          reorder_quantity,
          availability_status,
          expiry_date,
          unit_cost,
          sale_price,
          reimbursement_rate,
          created_at,
          updated_at`,
      [stockItemId, pharmacyTenantId, quantity],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  /**
   * Release a reservation back into the available pool. Used on
   * the payment failure / expiry path so the patient (or a
   * different patient) can buy the same SKU again.
   *
   *   quantity_reserved -= qty
   *   quantity_available += qty   (this one was debited at
   *                                reserve time and must come back)
   *
   * Guarded WHERE quantity_reserved >= qty for the same reason
   * as finalizeReservation.
   */
  async releaseReservation(
    stockItemId: string,
    pharmacyTenantId: string,
    quantity: number,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    if (!(quantity > 0)) return null;
    const { rows } = await runner.query(
      `UPDATE pharmacy_stock_items
          SET quantity_reserved  = quantity_reserved  - $3,
              quantity_available = quantity_available + $3
        WHERE id = $1
          AND pharmacy_tenant_id = $2
          AND quantity_reserved >= $3
        RETURNING
          id::text                          AS id,
          pharmacy_tenant_id::text          AS pharmacy_tenant_id,
          medication_code,
          medication_code_system,
          medication_name,
          active_substance,
          generic_group_code,
          quantity_available,
          quantity_reserved,
          reorder_threshold,
          reorder_quantity,
          availability_status,
          expiry_date,
          unit_cost,
          sale_price,
          reimbursement_rate,
          created_at,
          updated_at`,
      [stockItemId, pharmacyTenantId, quantity],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  async getInventoryOverviewForPharmacy(
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockInventoryOverview> {
    const { rows } = await runner.query(
      `SELECT
         COUNT(*)::int AS total_stock_items,
         COUNT(*) FILTER (
           WHERE si.reorder_threshold > 0
             AND si.quantity_available <= si.reorder_threshold
             AND si.availability_status <> 'not_stocked_anymore'
         )::int AS low_stock_count,
         COUNT(*) FILTER (
           WHERE si.expiry_date IS NOT NULL
             AND si.expiry_date <= CURRENT_DATE + ($2::int * INTERVAL '1 day')
         )::int AS expiring_soon_count,
         COUNT(*) FILTER (
           WHERE si.medication_catalog_id IS NOT NULL
         )::int AS linked_to_databank_count
       FROM pharmacy_stock_items si
       WHERE si.pharmacy_tenant_id = $1`,
      [pharmacyTenantId, EXPIRY_WARNING_DAYS],
    );
    const row = rows[0] as Record<string, unknown>;
    return {
      totalStockItems: Number(row.total_stock_items ?? 0),
      lowStockCount: Number(row.low_stock_count ?? 0),
      expiringSoonCount: Number(row.expiring_soon_count ?? 0),
      linkedToDatabankCount: Number(row.linked_to_databank_count ?? 0),
    };
  }

  /**
   * Count items at or below reorder threshold (excludes discontinued).
   */
  async countLowStockForPharmacy(
    pharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<number> {
    const { rows } = await runner.query(
      `SELECT COUNT(*)::int AS count
         FROM pharmacy_stock_items si
        WHERE si.pharmacy_tenant_id = $1
          AND si.reorder_threshold > 0
          AND si.quantity_available <= si.reorder_threshold
          AND si.availability_status <> 'not_stocked_anymore'`,
      [pharmacyTenantId],
    );
    return Number((rows[0] as Record<string, unknown>).count ?? 0);
  }

  async listPharmacyTenantIdsWithLowStock(
    runner: Querier = postgresService,
  ): Promise<string[]> {
    const { rows } = await runner.query(
      `SELECT DISTINCT pharmacy_tenant_id::text AS pharmacy_tenant_id
         FROM pharmacy_stock_items
        WHERE reorder_threshold > 0
          AND quantity_available <= reorder_threshold
          AND availability_status <> 'not_stocked_anymore'`,
    );
    return (rows as Record<string, unknown>[]).map((row) =>
      String(row.pharmacy_tenant_id)
    );
  }

  /**
   * Active stock row for the same medication + batch (duplicate guard).
   */
  async findActiveByMedicationAndBatch(
    pharmacyTenantId: string,
    medicationCode: string,
    medicationCodeSystem: string,
    batchNumber: string | null,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    const { rows } = await runner.query(
      `SELECT
         id::text                          AS id,
         pharmacy_tenant_id::text          AS pharmacy_tenant_id,
         medication_catalog_id::text       AS medication_catalog_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         generic_group_code,
         quantity_available,
         quantity_reserved,
         reorder_threshold,
         reorder_quantity,
         availability_status,
         supplier_reference,
         expiry_date,
         batch_number,
         unit_cost,
         sale_price,
         reimbursement_rate,
         created_at,
         updated_at
       FROM pharmacy_stock_items
       WHERE pharmacy_tenant_id = $1
         AND medication_code = $2
         AND medication_code_system = $3
         AND availability_status <> 'not_stocked_anymore'
         AND (
           ($4::text IS NULL AND batch_number IS NULL)
           OR batch_number = $4
         )
       LIMIT 1`,
      [pharmacyTenantId, medicationCode, medicationCodeSystem, batchNumber],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  async insertStockItem(
    input: {
      pharmacyTenantId: string;
      medicationCatalogId: string;
      medicationCode: string;
      medicationCodeSystem: MedicationCodeSystem;
      medicationName: string;
      activeSubstance: string | null;
      genericGroupCode: string | null;
      quantityAvailable: number;
      quantityReserved: number;
      reorderThreshold: number;
      availabilityStatus: MedicationAvailabilityStatus;
      supplierReference: string | null;
      expiryDate: string | null;
      batchNumber: string | null;
      salePrice: number | null;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem> {
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_stock_items (
         pharmacy_tenant_id,
         medication_catalog_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         generic_group_code,
         quantity_available,
         quantity_reserved,
         reorder_threshold,
         availability_status,
         supplier_reference,
         expiry_date,
         batch_number,
         sale_price
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::date, $14, $15)
       RETURNING
         id::text                          AS id,
         pharmacy_tenant_id::text          AS pharmacy_tenant_id,
         medication_catalog_id::text       AS medication_catalog_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         generic_group_code,
         quantity_available,
         quantity_reserved,
         reorder_threshold,
         reorder_quantity,
         availability_status,
         supplier_reference,
         expiry_date,
         batch_number,
         unit_cost,
         sale_price,
         reimbursement_rate,
         created_at,
         updated_at`,
      [
        input.pharmacyTenantId,
        input.medicationCatalogId,
        input.medicationCode,
        input.medicationCodeSystem,
        input.medicationName,
        input.activeSubstance,
        input.genericGroupCode,
        input.quantityAvailable,
        input.quantityReserved,
        input.reorderThreshold,
        input.availabilityStatus,
        input.supplierReference,
        input.expiryDate,
        input.batchNumber,
        input.salePrice,
      ],
    );
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  async linkMedicationCatalog(
    stockItemId: string,
    pharmacyTenantId: string,
    patch: {
      medicationCatalogId: string;
      medicationCode: string;
      medicationCodeSystem: MedicationCodeSystem;
      medicationName: string;
      activeSubstance: string | null;
      genericGroupCode: string | null;
      availabilityStatus: MedicationAvailabilityStatus;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_stock_items
          SET medication_catalog_id = $3,
              medication_code = $4,
              medication_code_system = $5,
              medication_name = $6,
              active_substance = $7,
              generic_group_code = $8,
              availability_status = $9
        WHERE id = $1
          AND pharmacy_tenant_id = $2
        RETURNING
          id::text                          AS id,
          pharmacy_tenant_id::text          AS pharmacy_tenant_id,
          medication_catalog_id::text       AS medication_catalog_id,
          medication_code,
          medication_code_system,
          medication_name,
          active_substance,
          generic_group_code,
          quantity_available,
          quantity_reserved,
          reorder_threshold,
          reorder_quantity,
          availability_status,
          supplier_reference,
          expiry_date,
          batch_number,
          unit_cost,
          sale_price,
          reimbursement_rate,
          created_at,
          updated_at`,
      [
        stockItemId,
        pharmacyTenantId,
        patch.medicationCatalogId,
        patch.medicationCode,
        patch.medicationCodeSystem,
        patch.medicationName,
        patch.activeSubstance,
        patch.genericGroupCode,
        patch.availabilityStatus,
      ],
    );
    if (rows.length === 0) return null;
    return rowToStockItem(rows[0] as Record<string, unknown>);
  }

  async listLowStockCandidatesForPharmacy(
    pharmacyTenantId: string,
    limit = 200,
    runner: Querier = postgresService,
  ): Promise<PharmacyStockItem[]> {
    const capped = Math.min(Math.max(limit, 1), 500);
    const { rows } = await runner.query(
      `SELECT
         id::text                          AS id,
         pharmacy_tenant_id::text          AS pharmacy_tenant_id,
         medication_catalog_id::text       AS medication_catalog_id,
         medication_code,
         medication_code_system,
         medication_name,
         active_substance,
         generic_group_code,
         quantity_available,
         quantity_reserved,
         reorder_threshold,
         reorder_quantity,
         availability_status,
         supplier_reference,
         expiry_date,
         batch_number,
         unit_cost,
         sale_price,
         reimbursement_rate,
         created_at,
         updated_at
       FROM pharmacy_stock_items
       WHERE pharmacy_tenant_id = $1
         AND reorder_threshold > 0
         AND quantity_available <= reorder_threshold
         AND availability_status <> 'not_stocked_anymore'
       ORDER BY quantity_available ASC, updated_at DESC
       LIMIT $2`,
      [pharmacyTenantId, capped],
    );
    return (rows as Record<string, unknown>[]).map(rowToStockItem);
  }
}

function toNumber(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  const n = Number.parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function toNullableNumber(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number") return v;
  const n = Number.parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
}

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function toDateOnly(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

function buildInventoryWhereClause(
  pharmacyTenantId: string,
  filters: PharmacyStockInventoryFilters,
): { where: string[]; params: unknown[] } {
  const params: unknown[] = [pharmacyTenantId];
  const where: string[] = ["si.pharmacy_tenant_id = $1"];

  const search = filters.search?.trim();
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where.push(
      `(si.medication_name ILIKE ${p}
        OR si.medication_code ILIKE ${p}
        OR COALESCE(si.batch_number, '') ILIKE ${p}
        OR COALESCE(si.supplier_reference, '') ILIKE ${p})`,
    );
  }

  if (filters.availabilityStatus) {
    params.push(filters.availabilityStatus);
    where.push(`si.availability_status = $${params.length}`);
  }

  if (filters.lowStockOnly) {
    where.push(
      `si.quantity_available <= si.reorder_threshold
       AND si.availability_status <> 'not_stocked_anymore'`,
    );
  }

  if (filters.underOrderOnly) {
    where.push(
      `(si.availability_status = 'under_order'
        OR EXISTS (
          SELECT 1
          FROM supplier_order_items soi
          JOIN supplier_orders so ON so.id = soi.supplier_order_id
          WHERE so.pharmacy_tenant_id = si.pharmacy_tenant_id
            AND soi.medication_code = si.medication_code
            AND soi.medication_code_system = si.medication_code_system
            AND so.status IN (${OPEN_SUPPLIER_ORDER_STATUS_SQL})
            AND soi.quantity_received < soi.quantity_ordered
        ))`,
    );
  }

  if (filters.discontinuedOnly) {
    where.push(`si.availability_status = 'not_stocked_anymore'`);
  }

  return { where, params };
}

function buildInventoryOrderBy(
  sortBy: PharmacyStockInventorySortKey | undefined,
  sortDir: "asc" | "desc" | undefined,
): string {
  const direction = sortDir === "desc" ? "DESC" : "ASC";
  switch (sortBy) {
    case "name":
      return sortDir === "desc"
        ? "si.medication_name DESC, si.medication_code DESC, si.created_at DESC"
        : "si.medication_name ASC, si.medication_code ASC, si.created_at DESC";
    case "updated":
      return `COALESCE(lm.last_movement_at, si.updated_at) ${direction}, si.medication_name ASC`;
    case "low_stock":
    default:
      return `(CASE
          WHEN si.availability_status <> 'not_stocked_anymore'
            AND si.quantity_available <= si.reorder_threshold
          THEN 0 ELSE 1
        END) ASC,
        si.medication_name ASC,
        si.medication_code ASC,
        si.created_at DESC`;
  }
}

function rowToStockListItem(row: Record<string, unknown>): PharmacyStockListItem {
  const quantityAvailable = toNumber(row.quantity_available);
  const reorderThreshold = toNumber(row.reorder_threshold);
  const availabilityStatus = row.availability_status as MedicationAvailabilityStatus;
  const discontinued = availabilityStatus === "not_stocked_anymore";
  const controlledFromStatus =
    availabilityStatus === "controlled_stock_requires_validation";

  return {
    id: String(row.id),
    medicationCode: String(row.medication_code),
    medicationCodeSystem: row.medication_code_system as MedicationCodeSystem,
    medicationName: String(row.medication_name),
    medicationCatalogId: row.medication_catalog_id == null
      ? null
      : String(row.medication_catalog_id),
    catalogDisplayName: row.catalog_display_name == null
      ? null
      : String(row.catalog_display_name),
    batchNumber: row.batch_number == null ? null : String(row.batch_number),
    quantityAvailable,
    quantityReserved: toNumber(row.quantity_reserved),
    reorderThreshold,
    availabilityStatus,
    isLowStock: !discontinued && quantityAvailable <= reorderThreshold,
    hasPendingSupplierOrder: row.has_pending_supplier_order === true,
    expectedRestockDate: toDateOnly(row.expected_restock_date),
    lastMovementAt: toIso(row.last_movement_at),
    expiryDate: toDateOnly(row.expiry_date),
    prescriptionRequired: row.prescription_required === true,
    securedPrescriptionRequired: row.secured_prescription_required === true,
    controlledSubstanceFlag: row.controlled_substance_flag === true ||
      controlledFromStatus,
    isMarketplaceEligible: Boolean(row.is_marketplace_eligible),
    hasMarketplaceListing: Boolean(row.has_marketplace_listing),
    isParapharmacy: Boolean(row.is_parapharmacy),
  };
}

function rowToStockItem(row: Record<string, unknown>): PharmacyStockItem {
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    medicationCatalogId: row.medication_catalog_id == null
      ? null
      : String(row.medication_catalog_id),
    medicationCode: String(row.medication_code),
    medicationCodeSystem: row.medication_code_system as MedicationCodeSystem,
    medicationName: String(row.medication_name),
    activeSubstance: row.active_substance == null
      ? null
      : String(row.active_substance),
    genericGroupCode: row.generic_group_code == null
      ? null
      : String(row.generic_group_code),
    quantityAvailable: toNumber(row.quantity_available),
    quantityReserved: toNumber(row.quantity_reserved),
    reorderThreshold: toNumber(row.reorder_threshold),
    reorderQuantity: toNumber(row.reorder_quantity),
    availabilityStatus: row.availability_status as MedicationAvailabilityStatus,
    supplierReference: row.supplier_reference == null
      ? null
      : String(row.supplier_reference),
    expiryDate: toDateOnly(row.expiry_date),
    batchNumber: row.batch_number == null ? null : String(row.batch_number),
    unitCost: toNullableNumber(row.unit_cost),
    salePrice: toNullableNumber(row.sale_price),
    reimbursementRate: toNullableNumber(row.reimbursement_rate),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

export const pharmacyStockRepository = new PharmacyStockRepository();
