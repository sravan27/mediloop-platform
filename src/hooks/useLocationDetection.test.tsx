/* @vitest-environment jsdom */
/**
 * Slice 6 regression tests.
 *
 * `useLocationDetection` used to read from `supabase.from('addresses')` to
 * decide whether to surface Luxembourg-specific UX (CNS card prompts, default
 * country, etc). After Slice 6 it goes through `fetchPatientAddressesApi`,
 * the same Neon endpoint every role uses for personal addresses.
 *
 * The behavior we lock in here:
 *   - missing profile or missing V2 access token => no API call, default LU
 *   - default address country drives `isLuxembourg` + `detectedFromAddress`
 *   - errors and missing-default both fall back to the LU default cleanly
 */
import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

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

import { useLocationDetection } from "./useLocationDetection";

function setProfile(profile: { id: string } | null) {
  (useAuthMock as Mock).mockReturnValue({ profile });
}

beforeEach(() => {
  useAuthMock.mockReset();
  getAccessTokenMock.mockReset();
  fetchPatientAddressesApiMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("useLocationDetection", () => {
  it("does not call the API and resolves to the LU default when there is no profile", async () => {
    setProfile(null);
    getAccessTokenMock.mockReturnValue("token-1");

    const { result } = renderHook(() => useLocationDetection());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(fetchPatientAddressesApiMock).not.toHaveBeenCalled();
    expect(result.current.locationPreference).toEqual({
      country: "LU",
      isLuxembourg: true,
      detectedFromAddress: false,
    });
  });

  it("does not call the API when authenticated but no V2 access token is present", async () => {
    setProfile({ id: "user-1" });
    getAccessTokenMock.mockReturnValue(null);

    const { result } = renderHook(() => useLocationDetection());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(fetchPatientAddressesApiMock).not.toHaveBeenCalled();
    expect(result.current.locationPreference.isLuxembourg).toBe(true);
    expect(result.current.locationPreference.detectedFromAddress).toBe(false);
  });

  it("detects Luxembourg from the default address", async () => {
    setProfile({ id: "user-1" });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([
      {
        id: "a-1",
        user_id: "user-1",
        street: "1 Rue X",
        city: "Luxembourg City",
        postal_code: "1234",
        country: "LU",
        type: "home",
        is_default: true,
      },
    ]);

    const { result } = renderHook(() => useLocationDetection());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(fetchPatientAddressesApiMock).toHaveBeenCalledTimes(1);
    expect(result.current.locationPreference).toEqual({
      country: "LU",
      isLuxembourg: true,
      detectedFromAddress: true,
    });
    expect(result.current.isLuxembourg).toBe(true);
  });

  it("detects France (non-LU) from the default address", async () => {
    setProfile({ id: "user-1" });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([
      {
        id: "a-2",
        user_id: "user-1",
        street: "1 Rue Y",
        city: "Paris",
        postal_code: "75001",
        country: "FR",
        type: "home",
        is_default: true,
      },
    ]);

    const { result } = renderHook(() => useLocationDetection());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.locationPreference).toEqual({
      country: "FR",
      isLuxembourg: false,
      detectedFromAddress: true,
    });
  });

  it("falls back to the LU default when no default address exists", async () => {
    setProfile({ id: "user-1" });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([]);

    const { result } = renderHook(() => useLocationDetection());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.locationPreference).toEqual({
      country: "LU",
      isLuxembourg: true,
      detectedFromAddress: false,
    });
  });

  it("falls back to the LU default when the API throws", async () => {
    setProfile({ id: "user-1" });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() => useLocationDetection());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.locationPreference).toEqual({
      country: "LU",
      isLuxembourg: true,
      detectedFromAddress: false,
    });
  });
});
