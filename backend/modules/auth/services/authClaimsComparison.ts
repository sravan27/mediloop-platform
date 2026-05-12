/**
 * Pure (no DB / network) comparison of JWT claims against the current
 * `auth.users` row. Lives in its own leaf file with **zero imports** so unit
 * tests can pull it in without dragging the rest of the auth service graph
 * (sessionService, postgres client, jose, …) through Deno's type checker.
 *
 * Used by `enhancedJwtService.verifyToken` as the authoritative drift check:
 * a JWT signature staying valid is not enough — the role/email it was minted
 * with must still match the row in DB, otherwise stale tabs keep surfacing
 * the OLD role after a re-registration / role change.
 */

export type AuthUsersClaimComparison = "missing" | "mismatch" | "match";

/**
 * Returns:
 * - `"missing"`   → no row exists for that user id (user was deleted while a
 *                   session row survived).
 * - `"mismatch"`  → row exists but role or email drifted from the JWT.
 * - `"match"`     → claims still align with the DB row.
 *
 * Comparison is case-insensitive on both fields. `null` / `undefined` is
 * normalised to the empty string before comparing, so two missing values are
 * considered equal (the upstream caller treats "blank role" as
 * unauthenticated regardless of this verdict).
 */
export function compareJwtClaimsToAuthUsersRow(
  jwt: { email?: string; role?: string },
  dbRow: { email?: string | null; role?: string | null } | null,
): AuthUsersClaimComparison {
  if (!dbRow) return "missing";
  const jwtRole = String(jwt.role || "").toLowerCase();
  const dbRole = String(dbRow.role || "").toLowerCase();
  const jwtEmail = String(jwt.email || "").toLowerCase();
  const dbEmail = String(dbRow.email || "").toLowerCase();
  if (jwtRole !== dbRole) return "mismatch";
  if (jwtEmail !== dbEmail) return "mismatch";
  return "match";
}
