/* @vitest-environment jsdom */
/**
 * Slice 9d-4 — `useWorkplaceSettings` hook tests.
 *
 * The hook is a thin Recoil/state wrapper around `workplaceService`. We
 * test that it:
 *   - hydrates from `fetchDoctorWorkplaces` on mount,
 *   - exposes the primary workplace + additional ones correctly,
 *   - re-fetches after a successful primary update,
 *   - sets `useMultipleWorkplaces` based on membership count.
 *
 * `workplaceService` itself is mocked because we already cover its
 * fetch contract in `workplaceService.test.ts` — what we're locking
 * down here is the hook's state-shape and refresh behavior.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useWorkplaceSettings } from "./useWorkplaceSettings";

const fetchDoctorWorkplacesMock = vi.fn();
const updatePrimaryWorkplaceMock = vi.fn();

vi.mock("@/services/workplaceService", () => ({
  fetchDoctorWorkplaces: (...args: unknown[]) =>
    fetchDoctorWorkplacesMock(...args),
  updatePrimaryWorkplace: (...args: unknown[]) =>
    updatePrimaryWorkplaceMock(...args),
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "u@test.com", role: "doctor" },
    isAuthenticated: true,
  }),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: vi.fn(),
}));

const sampleWorkplaces = [
  {
    id: "tenant-a",
    name: "Cabinet A",
    address: "",
    city: "",
    postal_code: "",
    phone: null,
    hours: null,
    created_at: "2025-01-01T00:00:00Z",
    updated_at: "2025-01-01T00:00:00Z",
    workplace_type: "cabinet" as const,
    description: null,
    is_primary: true,
    membership_id: "m-a",
  },
  {
    id: "tenant-b",
    name: "Clinic B",
    address: "",
    city: "",
    postal_code: "",
    phone: null,
    hours: null,
    created_at: "2025-02-01T00:00:00Z",
    updated_at: "2025-02-01T00:00:00Z",
    workplace_type: "clinic" as const,
    description: null,
    is_primary: false,
    membership_id: "m-b",
  },
];

describe("useWorkplaceSettings", () => {
  beforeEach(() => {
    fetchDoctorWorkplacesMock.mockReset();
    updatePrimaryWorkplaceMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("hydrates workplaces and derives primary + additional correctly", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValueOnce(sampleWorkplaces);

    const { result } = renderHook(() => useWorkplaceSettings());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.userWorkplaces).toEqual(sampleWorkplaces);
    expect(result.current.workplaces).toEqual(sampleWorkplaces); // alias
    expect(result.current.primaryWorkplaceId).toBe("tenant-a");
    expect(result.current.additionalWorkplaceIds).toEqual(["tenant-b"]);
    expect(result.current.useMultipleWorkplaces).toBe(true);
    expect(result.current.currentWorkplace?.id).toBe("tenant-a");
  });

  it("useMultipleWorkplaces=false when the user has a single workplace", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValueOnce([sampleWorkplaces[0]]);

    const { result } = renderHook(() => useWorkplaceSettings());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.useMultipleWorkplaces).toBe(false);
    expect(result.current.additionalWorkplaceIds).toEqual([]);
  });

  it("updatePrimaryWorkplace re-fetches workplaces on success", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValueOnce(sampleWorkplaces);
    updatePrimaryWorkplaceMock.mockResolvedValueOnce(true);
    const swapped = [
      { ...sampleWorkplaces[0], is_primary: false },
      { ...sampleWorkplaces[1], is_primary: true },
    ];
    fetchDoctorWorkplacesMock.mockResolvedValueOnce(swapped);

    const { result } = renderHook(() => useWorkplaceSettings());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok = false;
    await act(async () => {
      ok = (await result.current.updatePrimaryWorkplace("tenant-b")) ?? false;
    });

    expect(ok).toBe(true);
    expect(updatePrimaryWorkplaceMock).toHaveBeenCalledWith("user-1", "tenant-b");
    await waitFor(() =>
      expect(result.current.primaryWorkplaceId).toBe("tenant-b"),
    );
  });

  it("updatePrimaryWorkplace returns false on failure and does not re-fetch", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValueOnce(sampleWorkplaces);
    updatePrimaryWorkplaceMock.mockResolvedValueOnce(false);

    const { result } = renderHook(() => useWorkplaceSettings());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.updatePrimaryWorkplace("tenant-b");
    });

    expect(ok).toBe(false);
    expect(fetchDoctorWorkplacesMock).toHaveBeenCalledTimes(1);
  });
});
