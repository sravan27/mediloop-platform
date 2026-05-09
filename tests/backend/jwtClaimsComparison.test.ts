/**
 * Pure unit tests for `compareJwtClaimsToAuthUsersRow` — the security-critical
 * comparator that decides whether a presented JWT still represents the user
 * row in `auth.users`. Failing this comparison is the only thing standing
 * between an old-tab stale token and a privilege-retention bug (e.g. a former
 * doctor session that survives a re-registration as patient).
 *
 * No DB / network dependencies — runs in milliseconds.
 *
 * Run from repo root:
 *   deno test --config backend/deno.json --allow-net --allow-env --allow-read \
 *     tests/backend/jwtClaimsComparison.test.ts
 */

import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
// Import from the zero-dependency leaf module — pulling from
// `enhancedJwtService.ts` would force the test runner to type-check
// `sessionService.ts` (which has pre-existing TS errors unrelated to this fix).
import { compareJwtClaimsToAuthUsersRow } from "../../backend/modules/auth/services/authClaimsComparison.ts";

Deno.test("compareJwtClaimsToAuthUsersRow: identical role + email → match", () => {
  const verdict = compareJwtClaimsToAuthUsersRow(
    { email: "doc@example.com", role: "doctor" },
    { email: "doc@example.com", role: "doctor" },
  );
  assertEquals(verdict, "match");
});

Deno.test("compareJwtClaimsToAuthUsersRow: case-insensitive email match", () => {
  const verdict = compareJwtClaimsToAuthUsersRow(
    { email: "Doc@Example.COM", role: "doctor" },
    { email: "doc@example.com", role: "DOCTOR" },
  );
  assertEquals(verdict, "match");
});

Deno.test("compareJwtClaimsToAuthUsersRow: db row absent (deleted user) → missing", () => {
  const verdict = compareJwtClaimsToAuthUsersRow(
    { email: "doc@example.com", role: "doctor" },
    null,
  );
  assertEquals(verdict, "missing");
});

Deno.test(
  "compareJwtClaimsToAuthUsersRow: role drift after re-registration → mismatch",
  () => {
    const verdict = compareJwtClaimsToAuthUsersRow(
      { email: "ridam57@yahoo.fr", role: "doctor" }, // stale JWT body
      { email: "ridam57@yahoo.fr", role: "patient" }, // current DB row
    );
    assertEquals(verdict, "mismatch");
  },
);

Deno.test(
  "compareJwtClaimsToAuthUsersRow: email rotated for same user → mismatch",
  () => {
    const verdict = compareJwtClaimsToAuthUsersRow(
      { email: "old@example.com", role: "pharmacist" },
      { email: "new@example.com", role: "pharmacist" },
    );
    assertEquals(verdict, "mismatch");
  },
);

Deno.test(
  "compareJwtClaimsToAuthUsersRow: missing role on either side defaults to empty-string compare",
  () => {
    // Both empty/undefined → considered equal (downstream auth code treats as
    // unauthenticated regardless; we want this comparator to not raise here).
    const verdict = compareJwtClaimsToAuthUsersRow(
      { email: "x@example.com" },
      { email: "x@example.com", role: null },
    );
    assertEquals(verdict, "match");
  },
);

Deno.test(
  "compareJwtClaimsToAuthUsersRow: null email on db row but value on JWT → mismatch",
  () => {
    const verdict = compareJwtClaimsToAuthUsersRow(
      { email: "x@example.com", role: "doctor" },
      { email: null, role: "doctor" },
    );
    assertEquals(verdict, "mismatch");
  },
);
