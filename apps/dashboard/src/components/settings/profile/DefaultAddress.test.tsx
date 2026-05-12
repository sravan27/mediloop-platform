/* @vitest-environment jsdom */
/**
 * Slice 6 regression tests.
 *
 * Slice 6 deleted the dead `supabase.auth.getUser()` + `supabase.from('addresses')`
 * fallback that used to run when no V2 access token was present. The component
 * is now V2-only (Neon, role-agnostic). These tests pin down:
 *
 *   - empty state when no token (the deleted Supabase fallback no longer fires)
 *   - empty state when the Neon endpoint returns no default address
 *   - rendered card when the Neon endpoint returns a default address
 *
 * The "no token" path is what would silently regress if a future change
 * re-introduced any non-V2 read.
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
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

import { DefaultAddress } from "./DefaultAddress";

function renderWithProviders(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
    },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
}

function setAuth(over: { id: string | null; isLoading?: boolean }) {
  (useAuthMock as Mock).mockReturnValue({
    user: over.id ? { id: over.id } : null,
    isLoading: over.isLoading ?? false,
  });
}

beforeEach(() => {
  useAuthMock.mockReset();
  getAccessTokenMock.mockReset();
  fetchPatientAddressesApiMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("DefaultAddress", () => {
  it("renders the address card when the Neon endpoint returns a default address", async () => {
    setAuth({ id: "user-1" });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([
      {
        id: "a-1",
        user_id: "user-1",
        street: "10 Rue de Test",
        city: "Luxembourg City",
        postal_code: "1234",
        country: "Luxembourg",
        type: "home",
        is_default: true,
      },
    ]);

    renderWithProviders(<DefaultAddress />);

    expect(await screen.findByText("10 Rue de Test")).toBeTruthy();
    expect(screen.getByText("Luxembourg City, 1234")).toBeTruthy();
    expect(screen.getByText("Luxembourg")).toBeTruthy();
    expect(fetchPatientAddressesApiMock).toHaveBeenCalledTimes(1);
  });

  it("renders the empty state when no default address is returned", async () => {
    setAuth({ id: "user-1" });
    getAccessTokenMock.mockReturnValue("token-1");
    fetchPatientAddressesApiMock.mockResolvedValue([]);

    renderWithProviders(<DefaultAddress />);

    expect(
      await screen.findByText(/No default address set/i),
    ).toBeTruthy();
  });

  it("does NOT call the Neon endpoint when no V2 access token is present", async () => {
    setAuth({ id: "user-1" });
    getAccessTokenMock.mockReturnValue(null);
    fetchPatientAddressesApiMock.mockResolvedValue([]);

    renderWithProviders(<DefaultAddress />);

    await waitFor(() => {
      expect(
        screen.getByText(/No default address set/i),
      ).toBeTruthy();
    });
    expect(fetchPatientAddressesApiMock).not.toHaveBeenCalled();
  });
});
