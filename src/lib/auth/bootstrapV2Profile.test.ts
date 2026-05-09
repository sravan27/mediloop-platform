/* @vitest-environment jsdom */
/**
 * Regression: the cold-start bootstrap profile read from `mediloop_v2_user`
 * MUST carry `has_dashboard` and `dashboard_route` derived from the role.
 * Without them, `useDashboardAccess` falls back to a network `GET /api/auth/me/dashboard-access`
 * round-trip during the brief window between bootstrap and the full profile
 * fetch — which is what was leaving the dashboard spinner hanging.
 *
 * If this mapping ever drifts from the backend's role→dashboard table in
 * `databaseService.fetchAppSessionProfile`, the dashboard route assertion
 * here will fail loudly.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readBootstrapProfileFromV2Storage } from "./bootstrapV2Profile";
import {
  V2_SESSION_STORAGE_KEYS,
  persistV2SessionFromBackendLogin,
} from "@/lib/auth/v2SessionStorage";

function seed({
  userId,
  email,
  role,
  full_name,
}: {
  userId: string;
  email: string;
  role: string;
  full_name?: string;
}) {
  persistV2SessionFromBackendLogin({
    accessToken: "stub-access-token",
    refreshToken: "stub-refresh-token",
    userId,
  });
  localStorage.setItem(
    "mediloop_v2_user",
    JSON.stringify({ id: userId, email, role, full_name }),
  );
}

describe("readBootstrapProfileFromV2Storage — derives dashboard flags from role", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("pharmacist gets has_dashboard=true and dashboard_route=/pharmacy/dashboard", () => {
    seed({
      userId: "u-pharma",
      email: "p@example.com",
      role: "pharmacist",
      full_name: "Pharma Cist",
    });

    const out = readBootstrapProfileFromV2Storage("u-pharma");

    expect(out).not.toBeNull();
    expect(out!.profile.role).toBe("pharmacist");
    expect(out!.profile.has_dashboard).toBe(true);
    expect(out!.profile.dashboard_route).toBe("/pharmacy/dashboard");
  });

  it("pharmacy_owner is treated like a pharmacist for dashboard routing", () => {
    seed({
      userId: "u-owner",
      email: "owner@example.com",
      role: "pharmacy_owner",
    });

    const out = readBootstrapProfileFromV2Storage("u-owner");

    expect(out!.profile.has_dashboard).toBe(true);
    expect(out!.profile.dashboard_route).toBe("/pharmacy/dashboard");
  });

  it("doctor and cabinet_owner / doctor_owner all route to /doctor/dashboard", () => {
    for (const role of ["doctor", "cabinet_owner", "doctor_owner"]) {
      localStorage.clear();
      seed({ userId: `u-${role}`, email: `${role}@example.com`, role });
      const out = readBootstrapProfileFromV2Storage(`u-${role}`);
      expect(out!.profile.role).toBe(role);
      expect(out!.profile.has_dashboard).toBe(true);
      expect(out!.profile.dashboard_route).toBe("/doctor/dashboard");
    }
  });

  it("patient gets has_dashboard=true and dashboard_route=/dashboard", () => {
    seed({ userId: "u-pat", email: "pat@example.com", role: "patient" });

    const out = readBootstrapProfileFromV2Storage("u-pat");

    expect(out!.profile.has_dashboard).toBe(true);
    expect(out!.profile.dashboard_route).toBe("/dashboard");
  });

  it("superadmin gets has_dashboard=true and dashboard_route=/superadmin/dashboard", () => {
    seed({ userId: "u-sa", email: "sa@example.com", role: "superadmin" });

    const out = readBootstrapProfileFromV2Storage("u-sa");

    expect(out!.profile.has_dashboard).toBe(true);
    expect(out!.profile.dashboard_route).toBe("/superadmin/dashboard");
  });

  it("unknown role falls back to has_dashboard=false (defensive)", () => {
    seed({ userId: "u-x", email: "x@example.com", role: "unknown_role" });

    const out = readBootstrapProfileFromV2Storage("u-x");

    expect(out!.profile.has_dashboard).toBe(false);
    expect(out!.profile.dashboard_route).toBeNull();
  });

  it("returns null when stored user_id does not match the requested id (drift guard)", () => {
    seed({ userId: "u-1", email: "p@example.com", role: "pharmacist" });
    // Override the user id key directly to force the mismatch the function
    // uses to refuse a stale bootstrap.
    localStorage.setItem(V2_SESSION_STORAGE_KEYS.USER_ID, "u-2");

    const out = readBootstrapProfileFromV2Storage("u-1");

    expect(out).toBeNull();
  });
});
