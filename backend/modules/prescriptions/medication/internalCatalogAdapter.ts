import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  CountryCode,
  MedicationCodeSystem,
} from "../types/statuses.ts";
import type {
  MedicationLookupAdapter,
  MedicationReference,
  MedicationSearchQuery,
} from "./medicationLookupAdapter.ts";

/**
 * Default medication adapter for MVP — backed by the `medication_catalog`
 * table (see migration_058_medication_catalog.sql).
 *
 * The catalog is populated manually for now. When official BDPM / CNS / EU
 * imports come online, a separate adapter implementation will be added and
 * `defaultMedicationAdapter` (see ./index.ts) will be swapped out.
 */
export class InternalCatalogAdapter implements MedicationLookupAdapter {
  readonly name = "internal_catalog";
  readonly supportedCountries = "all" as const;

  async search(query: MedicationSearchQuery): Promise<MedicationReference[]> {
    const conditions: string[] = ["is_active = true"];
    const params: unknown[] = [];

    if (query.text) {
      params.push(`%${query.text}%`);
      conditions.push(`name ILIKE $${params.length}`);
    }
    if (query.code) {
      params.push(query.code);
      conditions.push(`code = $${params.length}`);
    }
    if (query.codeSystem) {
      params.push(query.codeSystem);
      conditions.push(`code_system = $${params.length}`);
    }
    if (query.countryCode) {
      params.push(query.countryCode);
      conditions.push(
        `(country_code IS NULL OR country_code = $${params.length})`,
      );
    }
    if (typeof query.isControlled === "boolean") {
      params.push(query.isControlled);
      conditions.push(`is_controlled = $${params.length}`);
    }

    const limit = clampLimit(query.limit);
    params.push(limit);

    const { rows } = await postgresService.query(
      `SELECT ${COLUMNS}
         FROM medication_catalog
        WHERE ${conditions.join(" AND ")}
        ORDER BY name ASC
        LIMIT $${params.length}`,
      params,
    );

    return (rows as Record<string, unknown>[]).map(rowToRef);
  }

  async findByCode(
    code: string,
    codeSystem: MedicationCodeSystem,
  ): Promise<MedicationReference | null> {
    const { rows } = await postgresService.query(
      `SELECT ${COLUMNS}
         FROM medication_catalog
        WHERE code = $1 AND code_system = $2 AND is_active = true
        LIMIT 1`,
      [code, codeSystem],
    );
    if (rows.length === 0) return null;
    return rowToRef(rows[0] as Record<string, unknown>);
  }

  async findById(id: string): Promise<MedicationReference | null> {
    const { rows } = await postgresService.query(
      `SELECT ${COLUMNS}
         FROM medication_catalog
        WHERE id = $1
        LIMIT 1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToRef(rows[0] as Record<string, unknown>);
  }
}

const COLUMNS = `
  id::text          AS id,
  code,
  code_system,
  name::text        AS name,
  active_substance,
  dosage_form,
  strength,
  route,
  box_size,
  unit,
  generic_group_code,
  is_generic,
  is_controlled,
  requires_secure_flow,
  country_code,
  reimbursement_rate,
  is_active,
  source,
  metadata
`;

function clampLimit(limit: number | undefined): number {
  if (!limit || limit < 1) return 20;
  if (limit > 100) return 100;
  return Math.floor(limit);
}

function rowToRef(row: Record<string, unknown>): MedicationReference {
  return {
    id: String(row.id),
    code: String(row.code),
    codeSystem: row.code_system as MedicationCodeSystem,
    name: String(row.name),
    activeSubstance: row.active_substance == null ? null : String(row.active_substance),
    dosageForm: row.dosage_form == null ? null : String(row.dosage_form),
    strength: row.strength == null ? null : String(row.strength),
    route: row.route == null ? null : String(row.route),
    boxSize: row.box_size == null ? null : Number(row.box_size),
    unit: row.unit == null ? null : String(row.unit),
    genericGroupCode: row.generic_group_code == null ? null : String(row.generic_group_code),
    isGeneric: Boolean(row.is_generic),
    isControlled: Boolean(row.is_controlled),
    requiresSecureFlow: Boolean(row.requires_secure_flow),
    countryCode: row.country_code == null ? null : (row.country_code as CountryCode),
    reimbursementRate: row.reimbursement_rate == null ? null : Number(row.reimbursement_rate),
    isActive: Boolean(row.is_active),
    source: String(row.source ?? "manual"),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
  };
}
