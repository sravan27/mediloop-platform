/**
 * Tiny read helper: membership_id -> user_id.
 *
 * Phase 2 PR 7 introduces this so the MedicationDispense FHIR
 * handler can attribute the dispensing pharmacist as a
 * `Practitioner` performer on each MedicationDispense.
 *
 * Why a single-purpose helper instead of a full memberships
 * repository?
 *
 *   - The only thing this code path needs is the `user_id`. A full
 *     repo would force us to model `role`, `status`, `is_primary`,
 *     etc., none of which the FHIR mirror cares about.
 *
 *   - We deliberately do NOT filter on `status='active'`. If a
 *     membership was revoked between basket assembly and payment,
 *     the FHIR record must still attribute the action to the
 *     person who actually performed it. Audit > current state.
 *
 *   - Returning `null` (rather than throwing) on a missing row
 *     lets the handler implement the user-confirmed graceful
 *     missing-mapping policy (warn + return success) without
 *     special-casing exceptions.
 *
 * The lookup target is `public.user_tenants(id)` — that's the
 * "membership" table per the Option C schema (schema.sql:117).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";

export interface MembershipUserLookup {
  findUserIdForMembership(membershipId: string): Promise<string | null>;
}

export class MembershipUserLookupRepository implements MembershipUserLookup {
  async findUserIdForMembership(membershipId: string): Promise<string | null> {
    const { rows } = await postgresService.query(
      `SELECT user_id
         FROM public.user_tenants
        WHERE id = $1
        LIMIT 1`,
      [membershipId],
    );
    if (rows.length === 0) return null;
    const value = (rows[0] as Record<string, unknown>).user_id;
    return typeof value === "string" ? value : null;
  }
}

export const membershipUserLookup: MembershipUserLookup =
  new MembershipUserLookupRepository();
