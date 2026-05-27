/**
 * Slice 9a — Unit tests for `RegistrationService.resolveTenantTypeAndName`.
 *
 * These tests do NOT hit the DB or the live backend. They exercise the
 * pure decision tree that maps `(role, workplaceKind, names)` to the
 * `tenant_type` and display name written to `public.tenants` at signup.
 *
 * Why this lives at the unit layer:
 *   - The integration test in `registration.test.ts` already verifies that
 *     `POST /api/auth/register` returns 201 and creates the user; what it
 *     can't easily check is whether `tenant_type` was set correctly without
 *     querying the DB.
 *   - `resolveTenantTypeAndName` is the single source of truth for that
 *     decision (Slice 9a-1), so a unit test here gives us fast, deterministic
 *     coverage of every branch.
 */

import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

import { registrationService } from "../../backend/modules/auth/services/registrationService.ts";

// `resolveTenantTypeAndName` returns the registration-internal value
// ("personal" / "cabinet" / "clinic" / "pharmacy") which is then mapped to
// the actual `tenant_type` column value by `tenantsRowTenantType`. The pair
// we assert below mirrors that pipeline.function expect(
  args: {
    role: string;
    fullName: string;
    workplaceName?: string;
    pharmacyName?: string;
    workplaceKind?: "cabinet" | "clinic" | "pharmacy" | "personal_health";
  },
): { tenantType: string; tenantName: string } {
  return registrationService.resolveTenantTypeAndName(args);
}

Deno.test("resolveTenantTypeAndName — patient → personal/personal_health", () => {
  const result = expect({ role: "patient", fullName: "Alice Patient" });
  assertEquals(result.tenantType, "personal");
  assertEquals(result.tenantName, "Alice Patient's Health Records");
});

Deno.test("resolveTenantTypeAndName — doctor (no workplaceKind) defaults to cabinet", () => {
  const result = expect({ role: "doctor", fullName: "Bob Solo" });
  assertEquals(result.tenantType, "cabinet");
  assertEquals(result.tenantName, "Dr. Bob Solo Cabinet");
});

Deno.test("resolveTenantTypeAndName — doctor + workplaceKind=cabinet honors custom name", () => {
  const result = expect({
    role: "doctor",
    fullName: "Bob Solo",
    workplaceName: "Cabinet Médical Limpertsberg",
    workplaceKind: "cabinet",
  });
  assertEquals(result.tenantType, "cabinet");
  assertEquals(result.tenantName, "Cabinet Médical Limpertsberg");
});

Deno.test("resolveTenantTypeAndName — doctor + workplaceKind=clinic → clinic", () => {
  const result = expect({
    role: "doctor",
    fullName: "Carla Founder",
    workplaceName: "Centre Médical Belair",
    workplaceKind: "clinic",
  });
  assertEquals(result.tenantType, "clinic");
  assertEquals(result.tenantName, "Centre Médical Belair");
});

Deno.test("resolveTenantTypeAndName — doctor + workplaceKind=clinic without name fallback", () => {
  const result = expect({
    role: "doctor",
    fullName: "Carla Founder",
    workplaceKind: "clinic",
  });
  assertEquals(result.tenantType, "clinic");
  assertEquals(result.tenantName, "Carla Founder's Clinic");
});

Deno.test("resolveTenantTypeAndName — doctor_owner alias treated like doctor", () => {
  const result = expect({
    role: "doctor_owner",
    fullName: "Dan Owner",
    workplaceKind: "cabinet",
  });
  assertEquals(result.tenantType, "cabinet");
  assertEquals(result.tenantName, "Dr. Dan Owner Cabinet");
});

Deno.test("resolveTenantTypeAndName — cabinet_owner alias still routes through doctor branch", () => {
  const result = expect({
    role: "cabinet_owner",
    fullName: "Eva Cabinet",
    workplaceKind: "clinic",
  });
  assertEquals(result.tenantType, "clinic");
  assertEquals(result.tenantName, "Eva Cabinet's Clinic");
});

Deno.test("resolveTenantTypeAndName — pharmacist → pharmacy with name", () => {
  const result = expect({
    role: "pharmacist",
    fullName: "Felix Pharmacist",
    pharmacyName: "Pharmacie du Centre",
  });
  assertEquals(result.tenantType, "pharmacy");
  assertEquals(result.tenantName, "Pharmacie du Centre");
});

Deno.test("resolveTenantTypeAndName — pharmacy_owner → pharmacy fallback name", () => {
  const result = expect({
    role: "pharmacy_owner",
    fullName: "Gina Owner",
  });
  assertEquals(result.tenantType, "pharmacy");
  assertEquals(result.tenantName, "Gina Owner's Pharmacy");
});

Deno.test("resolveTenantTypeAndName — unknown role falls back to personal", () => {
  const result = expect({ role: "nurse", fullName: "Hank Nurse" });
  assertEquals(result.tenantType, "personal");
  assertEquals(result.tenantName, "Hank Nurse's Account");
});

Deno.test("resolveTenantTypeAndName — case-insensitive role matching", () => {
  const result = expect({
    role: "DOCTOR",
    fullName: "Ivy Caps",
    workplaceKind: "clinic",
  });
  assertEquals(result.tenantType, "clinic");
});
