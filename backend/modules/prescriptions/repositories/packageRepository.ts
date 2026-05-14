import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  Package,
  PackageStatus,
  TemperatureRequirement,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `packages` (migration_069 + PR 8).
 *
 * Scope (Phase 2 PR 8):
 *   - create        — INSERT a fresh package for a paid order.
 *                     The 1:1 package-per-order rule is enforced at
 *                     the SERVICE layer (a SELECT-then-INSERT guard
 *                     inside the same transaction). We could promote
 *                     it to a partial unique index later, but the
 *                     business has signalled "MVP only", so keep the
 *                     migration light.
 *   - findById      — read for service / route.
 *   - findByOrderId — first-found, used by the "is there already a
 *                     package for this order?" precheck.
 *   - markSealed    — guarded transition created -> sealed, also
 *                     stamps packed_by_user_id + sealed_at +
 *                     tamper_evident_seal_code.
 *   - markStatus    — guarded transition for the package mirror of
 *                     a delivery state change (sealed -> picked_up,
 *                     picked_up -> delivered).
 *
 * No business rules / audit / outbox — that all lives in the
 * PackagingService.
 */

const COLUMNS = `
  id::text                              AS id,
  order_id::text                        AS order_id,
  pharmacy_tenant_id::text              AS pharmacy_tenant_id,
  package_reference,
  status,
  packed_by_user_id::text               AS packed_by_user_id,
  sealed_at,
  tamper_evident_seal_code,
  temperature_requirement,
  metadata,
  created_at,
  updated_at
`;

export interface CreatePackageRow {
  orderId: string;
  pharmacyTenantId: string;
  packageReference: string;
  temperatureRequirement: TemperatureRequirement;
  metadata: Record<string, unknown>;
}

export interface MarkPackageSealedInput {
  packageId: string;
  packedByUserId: string;
  tamperEvidentSealCode: string | null;
}

export class PackageRepository {
  async create(
    input: CreatePackageRow,
    runner: Querier = postgresService,
  ): Promise<Package> {
    const { rows } = await runner.query(
      `INSERT INTO packages (
         order_id,
         pharmacy_tenant_id,
         package_reference,
         status,
         temperature_requirement,
         metadata
       )
       VALUES ($1, $2, $3, 'created', $4, $5::jsonb)
       RETURNING ${COLUMNS}`,
      [
        input.orderId,
        input.pharmacyTenantId,
        input.packageReference,
        input.temperatureRequirement,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    if (rows.length === 0) {
      throw new Error("packages.create: insert returned no row");
    }
    return rowToPackage(rows[0] as Record<string, unknown>);
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<Package | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS} FROM packages WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToPackage(rows[0] as Record<string, unknown>);
  }

  /**
   * Returns ANY package for the given order, regardless of status.
   * Drives the 1:1 package-per-order guard in the service.
   */
  async findByOrderId(
    orderId: string,
    runner: Querier = postgresService,
  ): Promise<Package | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM packages
        WHERE order_id = $1
        ORDER BY created_at ASC
        LIMIT 1`,
      [orderId],
    );
    if (rows.length === 0) return null;
    return rowToPackage(rows[0] as Record<string, unknown>);
  }

  /**
   * Guarded transition `created` -> `sealed`. Returns null when the
   * row was in any other state (already sealed, already delivered,
   * returned, etc.) so the service can surface a 409.
   */
  async markSealed(
    input: MarkPackageSealedInput,
    runner: Querier = postgresService,
  ): Promise<Package | null> {
    const { rows } = await runner.query(
      `UPDATE packages
          SET status                    = 'sealed',
              packed_by_user_id         = $2,
              sealed_at                 = now(),
              tamper_evident_seal_code  = $3
        WHERE id = $1
          AND status = 'created'
        RETURNING ${COLUMNS}`,
      [input.packageId, input.packedByUserId, input.tamperEvidentSealCode],
    );
    if (rows.length === 0) return null;
    return rowToPackage(rows[0] as Record<string, unknown>);
  }

  /**
   * Guarded transition with a caller-supplied (oldStatus -> newStatus)
   * pair. Used to mirror delivery transitions on the package row.
   * Returns null when the package was in any state other than
   * `expectedStatus`.
   */
  async transitionStatus(
    input: {
      packageId: string;
      expectedStatus: PackageStatus;
      newStatus: PackageStatus;
    },
    runner: Querier = postgresService,
  ): Promise<Package | null> {
    const { rows } = await runner.query(
      `UPDATE packages
          SET status = $3
        WHERE id = $1
          AND status = $2
        RETURNING ${COLUMNS}`,
      [input.packageId, input.expectedStatus, input.newStatus],
    );
    if (rows.length === 0) return null;
    return rowToPackage(rows[0] as Record<string, unknown>);
  }
}

export const packageRepository = new PackageRepository();

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function parseJson(v: unknown): Record<string, unknown> {
  if (v == null) return {};
  if (typeof v === "object") return v as Record<string, unknown>;
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

function rowToPackage(row: Record<string, unknown>): Package {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    packageReference: String(row.package_reference),
    status: String(row.status) as PackageStatus,
    packedByUserId: row.packed_by_user_id == null
      ? null
      : String(row.packed_by_user_id),
    sealedAt: toIso(row.sealed_at),
    tamperEvidentSealCode: row.tamper_evident_seal_code == null
      ? null
      : String(row.tamper_evident_seal_code),
    temperatureRequirement: String(
      row.temperature_requirement,
    ) as TemperatureRequirement,
    metadata: parseJson(row.metadata),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}
