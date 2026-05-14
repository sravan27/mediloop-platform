/**
 * Phase 2 PR 4 — prescription visibility rules.
 *
 * Pure functions, no DB / no IO. Owns two responsibilities:
 *
 *   1. `buildScopeForActor(actor)` → the data scope a given actor is
 *      allowed to query (prescriber tenant / patient / forbidden).
 *   2. `isVisibleToActor(rx, actor)` → defence-in-depth post-load check
 *      for single-row endpoints. The repository's SQL already narrows
 *      results by scope; this function re-verifies the row before we
 *      hand it back to the caller — so a future bug in the SQL can't
 *      leak a row across a tenant or user boundary.
 *
 * ## Visibility model
 *
 * Prescriber roles (doctor, veterinarian, dentist, midwife) see every
 * prescription where `professional_tenant_id` matches their active
 * tenant. They do NOT see other tenants' rows, regardless of who the
 * patient is — including their own patients with a referral elsewhere.
 *
 * Patients see prescriptions where `patient_id` matches their user id,
 * but ONLY once the prescription has crossed the "shared with patient"
 * boundary. Internal pre-share states (`draft`, `clinically_validated`)
 * stay hidden. Cancelled prescriptions are visible only if they were at
 * some point signed — i.e. `signed_at IS NOT NULL`. A draft that was
 * cancelled before signing was never visible to the patient and stays
 * that way.
 *
 * Pharmacists, admins, and other roles return a `forbidden` scope. The
 * service maps that to a 403 today; later PRs will add pharmacy
 * visibility on top without touching prescriber/patient code paths.
 */

import type {
  Prescription,
  PrescriptionStatus,
} from "../types/index.ts";
import type { PrescriptionActor } from "./prescriptionService.ts";

const PRESCRIBER_ROLES: ReadonlySet<string> = new Set([
  "doctor",
  "veterinarian",
  "dentist",
  "midwife",
]);

/**
 * Statuses that are NOT yet shared with the patient. A patient querying
 * their own prescriptions filters these out. Note: any status not in
 * this set is considered patient-visible (subject to the
 * `cancelled + signed_at IS NOT NULL` refinement for cancellations).
 */
export const PRESCRIBER_INTERNAL_STATUSES: ReadonlySet<PrescriptionStatus> =
  new Set([
    "draft",
    "clinically_validated",
  ]);

export type PrescriptionVisibilityScope =
  | {
    kind: "prescriber";
    /** SQL filter: `professional_tenant_id = $tenantId`. */
    tenantId: string;
  }
  | {
    kind: "patient";
    /** SQL filter: `patient_id = $userId` AND not-yet-shared exclusion. */
    userId: string;
  }
  | { kind: "forbidden"; reason: string };

/**
 * Decide which scope the actor's role allows them to query. The service
 * passes the result straight to the repository, which builds the SQL
 * accordingly.
 */
export function buildScopeForActor(
  actor: PrescriptionActor,
): PrescriptionVisibilityScope {
  if (!actor.userId) {
    return { kind: "forbidden", reason: "missing_actor" };
  }

  if (PRESCRIBER_ROLES.has(actor.role)) {
    if (!actor.tenantId) {
      return { kind: "forbidden", reason: "missing_active_tenant" };
    }
    return { kind: "prescriber", tenantId: actor.tenantId };
  }

  if (actor.role === "patient") {
    return { kind: "patient", userId: actor.userId };
  }

  return { kind: "forbidden", reason: "role_cannot_read_prescriptions" };
}

/**
 * Post-load row-level visibility check. Returns `true` if the actor is
 * allowed to observe this specific prescription. Always pair this with
 * the repository's SQL filter — never rely on it alone.
 */
export function isVisibleToActor(
  rx: Prescription,
  actor: PrescriptionActor,
): boolean {
  const scope = buildScopeForActor(actor);
  switch (scope.kind) {
    case "prescriber":
      return rx.professionalTenantId === scope.tenantId;
    case "patient":
      return rx.patientId === scope.userId && isPatientVisibleStatus(rx);
    case "forbidden":
      return false;
  }
}

/**
 * Status-level visibility for the patient view.
 *
 * Hidden:
 *   - draft, clinically_validated   (still internal)
 *   - cancelled with no signature   (never reached the patient)
 *
 * Visible: everything else (signed, official_*, sent_to_*, fulfilled,
 * partially_fulfilled, expired, cancelled-after-signed, official-
 * submission-failed since the patient was told it was being submitted).
 */
export function isPatientVisibleStatus(rx: Prescription): boolean {
  if (PRESCRIBER_INTERNAL_STATUSES.has(rx.status)) return false;
  if (rx.status === "cancelled" && rx.signedAt == null) return false;
  return true;
}

/**
 * Encode `(createdAt, id)` into an opaque base64url cursor. Used by the
 * listing endpoint so callers don't have to inspect or construct cursor
 * internals. Returns `null` for a `null` row (i.e. the last page had
 * fewer than `limit` items).
 */
export function encodeListCursor(
  row: { createdAt: string; id: string } | null,
): string | null {
  if (!row) return null;
  const raw = JSON.stringify({ c: row.createdAt, i: row.id });
  return base64UrlEncode(raw);
}

/**
 * Decode an opaque cursor back into `(createdAt, id)`. Returns `null`
 * for `null` / empty input, throws `Error("invalid_cursor")` for
 * malformed data so the service can surface a 400. Validates the
 * shape — fields must be a non-empty string and the timestamp must be a
 * valid ISO date.
 */
export function decodeListCursor(
  raw: string | null | undefined,
): { createdAt: string; id: string } | null {
  if (!raw) return null;
  let decoded: string;
  try {
    decoded = base64UrlDecode(raw);
  } catch {
    throw new Error("invalid_cursor");
  }
  let parsed: { c?: unknown; i?: unknown };
  try {
    parsed = JSON.parse(decoded);
  } catch {
    throw new Error("invalid_cursor");
  }
  if (
    typeof parsed.c !== "string" ||
    typeof parsed.i !== "string" ||
    parsed.c.length === 0 ||
    parsed.i.length === 0
  ) {
    throw new Error("invalid_cursor");
  }
  if (Number.isNaN(Date.parse(parsed.c))) {
    throw new Error("invalid_cursor");
  }
  return { createdAt: parsed.c, id: parsed.i };
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

function base64UrlEncode(s: string): string {
  const b64 = btoa(s);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(s: string): string {
  const padded = s.replace(/-/g, "+").replace(/_/g, "/") +
    "===".slice((s.length + 3) % 4);
  return atob(padded);
}
