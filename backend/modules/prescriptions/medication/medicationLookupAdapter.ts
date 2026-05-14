import type {
  CountryCode,
  MedicationCodeSystem,
} from "../types/statuses.ts";

/**
 * A single medication record as seen by the prescription/pharmacy workflow.
 *
 * Wraps whatever the underlying provider returns (internal catalog, BDPM,
 * Luxembourg CNS reference, future external API) into a unified shape.
 *
 * Notes:
 *  - `genericGroupCode` lets pharmacy stock find substitutable products.
 *  - `requiresSecureFlow` and `isControlled` short-circuit prescription
 *    validation to escalate to the secure-signing path.
 *  - `metadata` carries provider-specific fields we don't model first-class
 *    (reimbursement details, ANSM warnings, etc.).
 */
export interface MedicationReference {
  id: string;
  code: string;
  codeSystem: MedicationCodeSystem;
  name: string;
  activeSubstance: string | null;
  dosageForm: string | null;
  strength: string | null;
  route: string | null;
  boxSize: number | null;
  unit: string | null;
  genericGroupCode: string | null;
  isGeneric: boolean;
  isControlled: boolean;
  requiresSecureFlow: boolean;
  countryCode: CountryCode | null;
  reimbursementRate: number | null;
  isActive: boolean;
  source: string;
  metadata: Record<string, unknown>;
}

export interface MedicationSearchQuery {
  /** Partial name match (case-insensitive). */
  text?: string;
  /** Exact match on `code` (combined with `codeSystem` if both provided). */
  code?: string;
  codeSystem?: MedicationCodeSystem;
  countryCode?: CountryCode;
  /** Restrict to controlled / non-controlled. Omit for both. */
  isControlled?: boolean;
  limit?: number;
}

/**
 * Contract every medication-data source must implement.
 *
 * MVP implementation: `InternalCatalogAdapter` — queries `medication_catalog`.
 * Future implementations:
 *   - `BdpmCsvAdapter` — bulk-imported French BDPM via CSV
 *   - `CnsLuxembourgAdapter` — Luxembourg national reference
 *   - `EuropeanMedicinesApiAdapter` — external EU API
 *
 * Adapters should be stateless or cache internally; callers do NOT cache.
 */
export interface MedicationLookupAdapter {
  readonly name: string;
  /** Restrict to medications relevant to this country code if non-null. */
  readonly supportedCountries: readonly CountryCode[] | "all";

  search(query: MedicationSearchQuery): Promise<MedicationReference[]>;
  findByCode(
    code: string,
    codeSystem: MedicationCodeSystem,
  ): Promise<MedicationReference | null>;
  findById(id: string): Promise<MedicationReference | null>;
}
