/* @vitest-environment jsdom */
/**
 * `useDashboardAccess` used to fire `GET /api/auth/me/dashboard-access` on
 * every dashboard mount, even though the same `has_dashboard`,
 * `dashboard_route` and `role` fields are already returned by
 * `GET /api/auth/profile` and live on `authState.profile`. On Neon free-tier
 * the redundant round-trip costs ~1s and could starve the profile request,
 * manifesting as the dashboard "Loading your dashboard..." spinner hanging.
 *
 * These tests pin down the new behavior:
 *  - When the Recoil profile carries a definite `has_dashboard` boolean,
 *    `useDashboardAccess` synthesizes a `useQuery`-shaped result from the
 *    profile and never hits the network.
 *  - When the profile is missing or incomplete, it falls back to the API.
 *  - While auth is still bootstrapping (`isLoading: true`) the hook stays in
 *    a loading state instead of racing the profile fetch.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { RecoilRoot, useSetRecoilState } from "recoil";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useEffect } from "react";

import { authState, type AuthState } from "@/store/auth/atoms";
import { useDashboardAccess } from "./useDashboardAccess";
import type { UserProfile } from "@/types/user";

function profileFixture(over: Partial<UserProfile>): UserProfile {
  return {
    id: "user-1",
    role: "pharmacist",
    role_id: "role-pharmacist",
    full_name: "Pharma Cist",
    email: "p@example.com",
    avatar_url: null,
    date_of_birth: null,
    city: null,
    auth_method: "password",
    is_blocked: false,
    doctor_logo_url: null,
    doctor_signature_url: null,
    pharmacist_stamp_url: null,
    pharmacist_signature_url: null,
    cns_card_front: null,
    cns_card_back: null,
    cns_number: null,
    deleted_at: null,
    created_at: null,
    updated_at: null,
    license_number: null,
    phone_number: null,
    address: null,
    pharmacy_id: null,
    pharmacy_name: null,
    pharmacy_logo_url: null,
    email_verified: true,
    has_dashboard: true,
    dashboard_route: "/pharmacy/dashboard",
    ...over,
  };
}

/**
 * Sets `authState` to the given value before children render, so the hook
 * sees a populated profile on first read.
 */
function HydrateAuth({
  authValue,
  children,
}: {
  authValue: AuthState;
  children: ReactNode;
}) {
  const setAuth = useSetRecoilState(authState);
  useEffect(() => {
    setAuth(authValue);
  }, [authValue, setAuth]);
  return <>{children}</>;
}

function makeWrapper(authValue: AuthState) {
  return ({ children }: { children: ReactNode }) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    return (
      <RecoilRoot>
        <QueryClientProvider client={queryClient}>
          <HydrateAuth authValue={authValue}>{children}</HydrateAuth>
        </QueryClientProvider>
      </RecoilRoot>
    );
  };
}

describe("useDashboardAccess — derives from Recoil profile when available", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn();
    vi.spyOn(console, "debug").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("returns dashboard access from the profile without firing /dashboard-access", async () => {
    const wrapper = makeWrapper({
      user: { id: "user-1", email: "p@example.com" },
      profile: profileFixture({}),
      permissions: [],
      isLoading: false,
    });

    const { result } = renderHook(() => useDashboardAccess(true), { wrapper });

    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toEqual({
      has_dashboard: true,
      dashboard_route: "/pharmacy/dashboard",
      role: "pharmacist",
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("respects `has_dashboard: false` from the profile (e.g. patient role)", async () => {
    const wrapper = makeWrapper({
      user: { id: "user-2", email: "pat@example.com" },
      profile: profileFixture({
        id: "user-2",
        role: "patient",
        role_id: "role-patient",
        has_dashboard: false,
        dashboard_route: null,
      }),
      permissions: [],
      isLoading: false,
    });

    const { result } = renderHook(() => useDashboardAccess(true), { wrapper });

    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toEqual({
      has_dashboard: false,
      dashboard_route: null,
      role: "patient",
    });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("stays in a loading state while auth is still bootstrapping (no profile yet)", async () => {
    const wrapper = makeWrapper({
      user: null,
      profile: null,
      permissions: [],
      isLoading: true,
    });

    const { result } = renderHook(() => useDashboardAccess(true), { wrapper });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.data).toBeUndefined();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("does not fire when `enabled` is false even if the profile is hydrated", async () => {
    const wrapper = makeWrapper({
      user: { id: "user-1", email: "p@example.com" },
      profile: profileFixture({}),
      permissions: [],
      isLoading: false,
    });

    const { result } = renderHook(() => useDashboardAccess(false), { wrapper });

    // Even with `enabled=false`, the profile path is synchronous data so the
    // hook still surfaces the value (it's the cheaper "use what you already
    // have" branch). The contract `useDashboardAccess(enabled=false)` only
    // gates the API fallback — it should never re-introduce a network call.
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(result.current.data?.has_dashboard).toBe(true);
  });

  it("falls back to GET /dashboard-access when the profile lacks has_dashboard", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        has_dashboard: true,
        dashboard_route: "/doctor/dashboard",
        role: "doctor",
      }),
      text: async () => "",
    } as unknown as Response);

    localStorage.setItem("auth_token", "stub-token");

    const wrapper = makeWrapper({
      user: { id: "user-3", email: "d@example.com" },
      profile: profileFixture({
        id: "user-3",
        // Simulates the offline-tolerant `mediloop_v2_user` bootstrap path
        // where dashboard flags are unknown until the API answers.
        has_dashboard: null,
        dashboard_route: null,
        role: "doctor",
      }),
      permissions: [],
      isLoading: false,
    });

    const { result } = renderHook(() => useDashboardAccess(true), { wrapper });

    await waitFor(() =>
      expect(result.current.data?.has_dashboard).toBe(true),
    );
    expect(result.current.data?.dashboard_route).toBe("/doctor/dashboard");
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    const calledUrl = (globalThis.fetch as unknown as { mock: { calls: unknown[][] } }).mock
      .calls[0][0] as string;
    expect(calledUrl).toContain("/api/auth/me/dashboard-access");
  });
});
