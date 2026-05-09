/* @vitest-environment jsdom */
/**
 * PersonalDetails — V2 read path + Slice 7b CNS persistence.
 *
 * Locks in:
 *   - With no V2 token in storage, the query goes straight to the V2 error
 *     path (no Supabase fallback, an honest error message).
 *   - With a V2 token + user id, `fetchProfileForV2Jwt` is called.
 *   - Unauthorized branch surfaces "Session expired".
 *   - `handleScanComplete` (Slice 7b) calls `patchAppProfile` with the scanned
 *     CNS fields, invalidates the profile cache, toasts success, and closes
 *     the scanner; on failure it shows a destructive toast and still closes.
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
import { render, screen, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const {
  fetchProfileForV2JwtMock,
  patchAppProfileMock,
  toastMock,
} = vi.hoisted(() => ({
  fetchProfileForV2JwtMock: vi.fn(),
  patchAppProfileMock: vi.fn(),
  toastMock: vi.fn(),
}));

vi.mock("@/hooks/auth/useProfileFetch", () => ({
  fetchProfileForV2Jwt: (...args: unknown[]) =>
    fetchProfileForV2JwtMock(...args),
}));

vi.mock("@/services/profileApi", () => ({
  patchAppProfile: (...args: unknown[]) => patchAppProfileMock(...args),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
  useToast: () => ({ toast: toastMock, toasts: [], dismiss: () => {} }),
}));

vi.mock("./profile/ProfileForm", () => ({
  ProfileForm: () => <div data-testid="profile-form" />,
}));
vi.mock("./profile/DefaultAddress", () => ({
  DefaultAddress: () => <div data-testid="default-address" />,
}));

// Expose `onScanCNS` so tests can open the scanner imperatively without
// rendering the full ProfileDisplay tree.
vi.mock("./profile/ProfileDisplay", () => ({
  ProfileDisplay: ({
    profile,
    onScanCNS,
  }: {
    profile: { full_name?: string };
    onScanCNS: () => void;
  }) => (
    <div>
      <div data-testid="profile-display">{profile?.full_name}</div>
      <button data-testid="open-scan" onClick={onScanCNS}>
        open scan
      </button>
    </div>
  ),
}));

// `CNSCardScanner` is replaced with a button that fires `onScanComplete` with
// known fixtures; this lets us assert the patchAppProfile call payload.
vi.mock("./CNSCardScanner", () => ({
  default: ({
    onScanComplete,
  }: {
    onClose: () => void;
    onScanComplete: (
      front: string,
      back: string,
      cardNumber: string,
    ) => void | Promise<void>;
  }) => (
    <button
      data-testid="cns-scan-trigger"
      onClick={() =>
        onScanComplete(
          "https://example.test/cns-front.png",
          "https://example.test/cns-back.png",
          "1234567890123",
        )
      }
    >
      simulate scan
    </button>
  ),
}));

import PersonalDetails from "./PersonalDetails";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";

interface RenderResult {
  client: QueryClient;
  invalidateSpy: ReturnType<typeof vi.spyOn>;
}

function renderWithQueryClient(node: ReactNode): RenderResult {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(client, "invalidateQueries");
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
  return { client, invalidateSpy };
}

function seedV2Storage(): void {
  localStorage.setItem(V2_SESSION_STORAGE_KEYS.USER_ID, "user-1");
  localStorage.setItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN, "tok-1");
}

const okProfile = {
  status: "ok" as const,
  profile: {
    id: "user-1",
    full_name: "Pat Patient",
    email: "pat@example.com",
    role: "patient",
  },
  permissions: [],
};

beforeEach(() => {
  localStorage.clear();
  fetchProfileForV2JwtMock.mockReset();
  patchAppProfileMock.mockReset();
  toastMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  localStorage.clear();
});

describe("PersonalDetails — V2 query path", () => {
  it("renders the Session-expired error when no V2 storage is present", async () => {
    renderWithQueryClient(<PersonalDetails />);
    expect(await screen.findByText(/session expired/i)).toBeTruthy();
    expect(fetchProfileForV2JwtMock).not.toHaveBeenCalled();
  });

  it("calls fetchProfileForV2Jwt with the stored user id and access token", async () => {
    seedV2Storage();
    (fetchProfileForV2JwtMock as Mock).mockResolvedValue(okProfile);

    renderWithQueryClient(<PersonalDetails />);

    await waitFor(() => {
      expect(fetchProfileForV2JwtMock).toHaveBeenCalledWith("user-1", "tok-1");
    });
    expect(await screen.findByTestId("profile-display")).toBeTruthy();
  });

  it("surfaces the unauthorized branch as a 'Session expired' error", async () => {
    seedV2Storage();
    (fetchProfileForV2JwtMock as Mock).mockResolvedValue({
      status: "unauthorized",
    });

    renderWithQueryClient(<PersonalDetails />);
    expect(await screen.findByText(/session expired/i)).toBeTruthy();
  });
});

describe("PersonalDetails — Slice 7b CNS persistence", () => {
  it("calls patchAppProfile with the scanned CNS fields, invalidates profile cache, and toasts success", async () => {
    seedV2Storage();
    (fetchProfileForV2JwtMock as Mock).mockResolvedValue(okProfile);
    (patchAppProfileMock as Mock).mockResolvedValue({
      profile: {
        ...okProfile.profile,
        cns_number: "1234567890123",
        cns_card_front: "https://example.test/cns-front.png",
        cns_card_back: "https://example.test/cns-back.png",
      },
      permissions: [],
    });

    const { invalidateSpy } = renderWithQueryClient(<PersonalDetails />);

    const open = await screen.findByTestId("open-scan");
    await act(async () => {
      open.click();
    });
    const trigger = await screen.findByTestId("cns-scan-trigger");
    await act(async () => {
      trigger.click();
    });

    await waitFor(() => {
      expect(patchAppProfileMock).toHaveBeenCalledTimes(1);
    });
    expect(patchAppProfileMock).toHaveBeenCalledWith({
      cns_number: "1234567890123",
      cns_card_front_url: "https://example.test/cns-front.png",
      cns_card_back_url: "https://example.test/cns-back.png",
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["profile"] });
    });
    await waitFor(() => {
      expect(
        toastMock.mock.calls.some(
          ([arg]) =>
            (arg as { title?: string } | undefined)?.title === "CNS card saved",
        ),
      ).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByTestId("cns-scan-trigger")).toBeNull();
    });
  });

  it("shows a destructive toast when patchAppProfile fails and still closes the scanner", async () => {
    seedV2Storage();
    (fetchProfileForV2JwtMock as Mock).mockResolvedValue(okProfile);
    (patchAppProfileMock as Mock).mockRejectedValue(new Error("Update failed"));

    renderWithQueryClient(<PersonalDetails />);

    const open = await screen.findByTestId("open-scan");
    await act(async () => {
      open.click();
    });
    const trigger = await screen.findByTestId("cns-scan-trigger");
    await act(async () => {
      trigger.click();
    });

    await waitFor(() => {
      expect(patchAppProfileMock).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(
        toastMock.mock.calls.some(([arg]) => {
          const a = arg as
            | { title?: string; variant?: string; description?: string }
            | undefined;
          return (
            a?.title === "Could not save CNS card" &&
            a?.variant === "destructive"
          );
        }),
      ).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByTestId("cns-scan-trigger")).toBeNull();
    });
  });
});
