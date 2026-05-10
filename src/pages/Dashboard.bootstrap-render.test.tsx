/* @vitest-environment jsdom */
/**
 * Integration test for the post-login Dashboard render path that has been
 * misbehaving for the pharmacy user.
 *
 * The cold-start order of operations is:
 *   1. AuthProvider reads `mediloop_v2_user` from localStorage and seeds
 *      Recoil with a "bootstrap profile" (role + dashboard flags) so the
 *      sidebar can render immediately.
 *   2. `useDashboardAccess` should *derive* `{ has_dashboard, dashboard_route,
 *      role }` from that profile synchronously — zero round-trips.
 *   3. Dashboard renders the layout + DashboardRouter for the pharmacist.
 *
 * The freeze the user kept hitting was caused by step 2 silently returning
 * `data: undefined / isLoading: false` (TanStack Query v5 renamed
 * `isLoading` semantics to `isPending`). With `data` undefined and
 * `dashAccessLoading` false, Dashboard hit `return null` — a blank white
 * screen — while the network request hung.
 *
 * These tests pin the contract:
 *   - With the bootstrap profile in Recoil, Dashboard renders the dashboard
 *     content and never `return null`-s.
 *   - No `GET /api/auth/me/dashboard-access` fetch fires.
 *   - The user is not redirected to /login or /unauthorized.
 *   - The fallback API path is exercised when the profile lacks
 *     `has_dashboard` (offline-tolerant bootstrap before the API is reachable).
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { RecoilRoot, useSetRecoilState } from "recoil";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { authState, type AuthState } from "@/store/auth/atoms";
import type { UserProfile } from "@/types/user";

const navigateMock = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

// Stub the heavy children — we only care about Dashboard's orchestration logic
// (does it render the children at all, or short-circuit to null / loader).
vi.mock("@/components/dashboard/DashboardRouter", () => ({
  default: ({ userRole, forcePatientView }: { userRole: string; forcePatientView: boolean }) => (
    <div data-testid="dashboard-router">
      DashboardRouter:{userRole}:{String(forcePatientView)}
    </div>
  ),
}));
vi.mock("@/components/layout/UnifiedLayoutTemplate", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="unified-layout">{children}</div>
  ),
}));
vi.mock("@/components/layout/DoctorLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="doctor-layout">{children}</div>
  ),
}));
vi.mock("@/components/layout/PatientLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="patient-layout">{children}</div>
  ),
}));
vi.mock("@/components/auth/RequireRoleGuard", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/contexts/CartContext", () => ({
  CartProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/contexts/MessagesAboutContext", () => ({
  MessagesAboutProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/messages/MessagesAboutPanel", () => ({
  default: () => <div data-testid="messages-about-panel" />,
}));
vi.mock("@/components/activity/ActivityFeed", () => ({
  ActivityFeed: () => <div data-testid="activity-feed" />,
}));
vi.mock("@/components/activity/Advertisements", () => ({
  Advertisements: () => <div data-testid="advertisements" />,
}));
vi.mock("@/components/ui/scroll-area", () => ({
  ScrollArea: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import Dashboard from "./Dashboard";

function profileFixture(over: Partial<UserProfile>): UserProfile {
  return {
    id: "user-pharma-1",
    role: "pharmacist",
    role_id: null,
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

function HydrateAuth({
  authValue,
  children,
}: {
  authValue: AuthState;
  children: React.ReactNode;
}) {
  const setAuth = useSetRecoilState(authState);
  React.useEffect(() => {
    setAuth(authValue);
  }, [authValue, setAuth]);
  return <>{children}</>;
}

function renderDashboard(authValue: AuthState, initialRoute: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <RecoilRoot>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <HydrateAuth authValue={authValue}>
            <Dashboard />
          </HydrateAuth>
        </MemoryRouter>
      </QueryClientProvider>
    </RecoilRoot>,
  );
}

describe("Dashboard — bootstrap profile renders without firing /dashboard-access", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    navigateMock.mockReset();
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn();
    vi.spyOn(console, "debug").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("pharmacist with bootstrap profile renders DashboardRouter inside UnifiedLayout — no fetch, no redirect", async () => {
    const authValue: AuthState = {
      user: { id: "user-pharma-1", email: "p@example.com" },
      profile: profileFixture({}),
      permissions: [],
      isLoading: false,
    };

    renderDashboard(authValue, "/dashboard?view=pharmacy&section=prescriptions");

    await waitFor(() => {
      expect(screen.getByTestId("dashboard-router")).toBeInTheDocument();
    });
    expect(screen.getByTestId("unified-layout")).toBeInTheDocument();
    expect(screen.queryByText(/Loading your dashboard/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Preparing your dashboard/i)).not.toBeInTheDocument();

    // Critical regression: useDashboardAccess must derive from profile, not network.
    expect(globalThis.fetch).not.toHaveBeenCalled();

    // No bounce to /login or /unauthorized — bootstrap profile is fully sufficient.
    const navTargets = navigateMock.mock.calls.map((c) => c[0]);
    expect(navTargets).not.toContain("/login");
    expect(navTargets).not.toContain("/unauthorized");
  });

  it("pharmacy_owner is treated like pharmacist (UnifiedLayout, no fetch)", async () => {
    const authValue: AuthState = {
      user: { id: "user-owner-1", email: "owner@example.com" },
      profile: profileFixture({
        id: "user-owner-1",
        role: "pharmacy_owner",
        full_name: "Pharma Owner",
        has_dashboard: true,
        dashboard_route: "/pharmacy/dashboard",
      }),
      permissions: [],
      isLoading: false,
    };

    renderDashboard(authValue, "/dashboard?view=pharmacy");

    await waitFor(() => {
      expect(screen.getByTestId("dashboard-router")).toBeInTheDocument();
    });
    expect(screen.getByTestId("unified-layout")).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("doctor uses DoctorLayout and never blanks the page", async () => {
    const authValue: AuthState = {
      user: { id: "user-doc-1", email: "d@example.com" },
      profile: profileFixture({
        id: "user-doc-1",
        role: "doctor",
        full_name: "Dr. Who",
        has_dashboard: true,
        dashboard_route: "/doctor/dashboard",
      }),
      permissions: [],
      isLoading: false,
    };

    renderDashboard(authValue, "/dashboard?view=profile");

    await waitFor(() => {
      expect(screen.getByTestId("dashboard-router")).toBeInTheDocument();
    });
    expect(screen.getByTestId("doctor-layout")).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("patient uses PatientLayout and renders content", async () => {
    const authValue: AuthState = {
      user: { id: "user-pat-1", email: "pat@example.com" },
      profile: profileFixture({
        id: "user-pat-1",
        role: "patient",
        full_name: "Patty Patient",
        has_dashboard: true,
        dashboard_route: "/dashboard",
      }),
      permissions: [],
      isLoading: false,
    };

    renderDashboard(authValue, "/dashboard");

    await waitFor(() => {
      expect(screen.getByTestId("dashboard-router")).toBeInTheDocument();
    });
    expect(screen.getByTestId("patient-layout")).toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("shows the loader (not a blank page) while auth is still bootstrapping", () => {
    const authValue: AuthState = {
      user: null,
      profile: null,
      permissions: [],
      isLoading: true,
    };

    renderDashboard(authValue, "/dashboard");

    expect(screen.getByText(/Loading your dashboard/i)).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-router")).not.toBeInTheDocument();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("shows the loader (not a blank page) while the API fallback is in flight", async () => {
    // Pharmacist whose bootstrap profile lacks `has_dashboard` — i.e. the
    // offline-tolerant `mediloop_v2_user` path that never received the dash
    // flags. `useDashboardAccess` should fall back to the API and the page
    // must show the spinner while it waits, NOT return null (blank page).
    let resolveFetch: (r: Response) => void = () => {};
    const pendingFetch = new Promise<Response>((r) => {
      resolveFetch = r;
    });
    vi.mocked(globalThis.fetch).mockReturnValue(pendingFetch);
    localStorage.setItem("auth_token", "stub-token");

    const authValue: AuthState = {
      user: { id: "user-1", email: "p@example.com" },
      profile: profileFixture({
        has_dashboard: null,
        dashboard_route: null,
      }),
      permissions: [],
      isLoading: false,
    };

    renderDashboard(authValue, "/dashboard");

    // While the network fallback is pending, the page must NOT be blank.
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText(/Loading your dashboard/i)).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-router")).not.toBeInTheDocument();

    // Once the API answers, content appears.
    resolveFetch({
      ok: true,
      status: 200,
      json: async () => ({
        has_dashboard: true,
        dashboard_route: "/pharmacy/dashboard",
        role: "pharmacist",
      }),
      text: async () => "",
    } as unknown as Response);

    await waitFor(() => {
      expect(screen.getByTestId("dashboard-router")).toBeInTheDocument();
    });
    expect(screen.queryByText(/Loading your dashboard/i)).not.toBeInTheDocument();
  });

  it("redirects to /unauthorized (does not blank) when profile has has_dashboard=false", async () => {
    const authValue: AuthState = {
      user: { id: "user-blocked", email: "x@example.com" },
      profile: profileFixture({
        id: "user-blocked",
        role: "patient",
        has_dashboard: false,
        dashboard_route: null,
      }),
      permissions: [],
      isLoading: false,
    };

    renderDashboard(authValue, "/dashboard");

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/unauthorized", { replace: true });
    });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
