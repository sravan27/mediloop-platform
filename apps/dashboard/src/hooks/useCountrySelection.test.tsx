/* @vitest-environment jsdom */
/**
 * Slice 6 regression tests.
 *
 * `useCountrySelection` used to read from `supabase.from('addresses')` directly
 * to decide whether to open the country-picker dialog. After Slice 6 it goes
 * through `fetchPatientAddressesApi` (Neon, V2-only, role-agnostic). These
 * tests pin down the new wiring:
 *
 *   - localStorage takes precedence over the API (no network on warm start)
 *   - the API is hit only when authenticated AND a V2 access token is present
 *   - Luxembourg / France / unrecognized country branches all behave correctly
 *   - selecting a country persists the choice and closes the dialog
 *
 * The token guard (`getAccessToken()`) is the part that would silently regress
 * if a future change re-introduced an unguarded fetch — so it gets explicit
 * coverage here.
 */
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  type Mock,
} from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { RecoilRoot } from "recoil";
import type { ReactNode } from "react";

const {
  useAuthMock,
  getAccessTokenMock,
  fetchPatientAddressesApiMock,
} = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
  getAccessTokenMock: vi.fn(),
  fetchPatientAddressesApiMock: vi.fn(),
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock("@/lib/activeContext", () => ({
  getAccessToken: () => getAccessTokenMock(),
}));

vi.mock("@/services/clinicalApi", () => ({
  fetchPatientAddressesApi: (...args: unknown[]) =>
    fetchPatientAddressesApiMock(...args),
}));

import { useCountrySelection } from "./useCountrySelection";

const wrapper = ({ children }: { children: ReactNode }) => (
  <RecoilRoot>{children}</RecoilRoot>
);

const STABLE_USER = { id: "user-1", email: "u@example.com" };

function setAuth(over: { isAuthenticated: boolean; user?: unknown }) {
  (useAuthMock as Mock).mockReturnValue({
    isAuthenticated: over.isAuthenticated,
    user: over.user ?? null,
  });
}

beforeEach(() => {
  localStorage.clear();
  useAuthMock.mockReset();
  getAccessTokenMock.mockReset();
  fetchPatientAddressesApiMock.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  localStorage.clear();
});

describe("useCountrySelection", () => {
  it("uses the saved country from localStorage and never calls the API", async () => {
    localStorage.setItem("selectedCountry", "LU");
    setAuth({ isAuthenticated: true, user: STABLE_USER });
    getAccessTokenMock.mockReturnValue("token-1");

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.selectionComplete).toBe(true);
    });
    expect(result.current.selectedCountry).toBe("LU");
    expect(result.current.open).toBe(false);
    expect(fetchPatientAddressesApiMock).not.toHaveBeenCalled();
  });

  it("opens the dialog and never hits the API when the user is unauthenticated", async () => {
    setAuth({ isAuthenticated: false });
    getAccessTokenMock.mockReturnValue(null);

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.open).toBe(true);
    });
    expect(result.current.selectionComplete).toBe(false);
    expect(fetchPatientAddressesApiMock).not.toHaveBeenCalled();
  });

  it("does NOT call the API when authenticated but no V2 access token is present", async () => {
    setAuth({ isAuthenticated: true, user: STABLE_USER });
    getAccessTokenMock.mockReturnValue(null);

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.open).toBe(true);
    });
    expect(fetchPatientAddressesApiMock).not.toHaveBeenCalled();
  });

  it("closes the dialog when the user's default address is in Luxembourg", async () => {
    setAuth({ isAuthenticated: true, user: STABLE_USER });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([
      {
        id: "a-1",
        user_id: STABLE_USER.id,
        street: "1 Rue X",
        city: "Luxembourg City",
        postal_code: "1234",
        country: "Luxembourg",
        type: "home",
        is_default: true,
      },
    ]);

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.selectionComplete).toBe(true);
    });
    // The hook now dedupes by `user.id` via `hasCheckedForUserIdRef`, so the
    // initial address check fires exactly once per user identity even with
    // React Strict Mode double-invokes and parent re-renders feeding in a
    // fresh `user` reference. If this assertion ever loosens, the 5x repeat
    // log noise on the home page is back.
    expect(fetchPatientAddressesApiMock).toHaveBeenCalledTimes(1);
    expect(result.current.open).toBe(false);
  });

  it("closes the dialog when the user's default address is in France", async () => {
    setAuth({ isAuthenticated: true, user: STABLE_USER });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([
      {
        id: "a-2",
        user_id: STABLE_USER.id,
        street: "1 Rue Y",
        city: "Paris",
        postal_code: "75001",
        country: "France",
        type: "home",
        is_default: true,
      },
    ]);

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.selectionComplete).toBe(true);
    });
    expect(result.current.open).toBe(false);
  });

  it("opens the dialog when the user has no default address", async () => {
    setAuth({ isAuthenticated: true, user: STABLE_USER });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([]);

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.open).toBe(true);
    });
    expect(result.current.selectionComplete).toBe(false);
  });

  it("opens the dialog when the user's default address is in an unrecognized country", async () => {
    setAuth({ isAuthenticated: true, user: STABLE_USER });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([
      {
        id: "a-3",
        user_id: STABLE_USER.id,
        street: "10 Downing",
        city: "London",
        postal_code: "SW1",
        country: "United Kingdom",
        type: "home",
        is_default: true,
      },
    ]);

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.open).toBe(true);
    });
    expect(result.current.selectionComplete).toBe(false);
  });

  it("opens the dialog when the API call fails", async () => {
    setAuth({ isAuthenticated: true, user: STABLE_USER });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.open).toBe(true);
    });
    expect(result.current.selectionComplete).toBe(false);
  });

  it("handleSelectCountry persists the choice and closes the dialog", async () => {
    setAuth({ isAuthenticated: false });
    getAccessTokenMock.mockReturnValue(null);

    const { result } = renderHook(() => useCountrySelection(), { wrapper });

    await waitFor(() => {
      expect(result.current.open).toBe(true);
    });

    act(() => {
      result.current.setSelectedCountry("FR");
    });
    act(() => {
      result.current.handleSelectCountry();
    });

    expect(localStorage.getItem("selectedCountry")).toBe("FR");
    expect(result.current.open).toBe(false);
    expect(result.current.selectionComplete).toBe(true);
  });
});
