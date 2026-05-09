/* @vitest-environment jsdom */
/**
 * Slice 7a regression tests.
 *
 * `useSidebarUserProfile.handleFileChange` used to do `supabase.auth.getUser()`
 * + `supabase.storage.from(...).upload()` + `supabase.from('profiles').update`
 * + `supabase.from('pharmacy_metadata').upsert` for non-doctor uploads. After
 * Slice 7a:
 *   - doctor → `uploadProfessionalAssetApi("stamp", file)` (already Neon)
 *   - patient → `uploadUserAvatarApi(file)` (Neon presigned PUT)
 *   - pharmacist → `uploadProfessionalAssetApi("stamp")` (pharmacy logo / Slice 7b)
 *
 * These tests assert which upload pathway gets used per role and that the
 * dead Supabase paths can never be re-introduced silently.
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
import { renderHook, act } from "@testing-library/react";
import { RecoilRoot } from "recoil";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const {
  uploadProfessionalAssetApiMock,
  uploadUserAvatarApiMock,
  toastMock,
  useAuthMock,
  refreshV2SessionAfterProfessionalAssetMock,
} = vi.hoisted(() => ({
  uploadProfessionalAssetApiMock: vi.fn(),
  uploadUserAvatarApiMock: vi.fn(),
  toastMock: vi.fn(),
  useAuthMock: vi.fn(),
  refreshV2SessionAfterProfessionalAssetMock: vi.fn(),
}));

vi.mock("@/services/professionalAssetsApi", () => ({
  uploadProfessionalAssetApi: (...args: unknown[]) =>
    uploadProfessionalAssetApiMock(...args),
}));
vi.mock("@/services/avatarApi", () => ({
  uploadUserAvatarApi: (...args: unknown[]) => uploadUserAvatarApiMock(...args),
}));
vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => useAuthMock(),
}));
vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
  useToast: () => ({ toast: toastMock, toasts: [], dismiss: () => {} }),
}));
vi.mock("@/hooks/auth/refreshV2SessionAfterProfessionalAsset", () => ({
  refreshV2SessionAfterProfessionalAsset: (...args: unknown[]) =>
    refreshV2SessionAfterProfessionalAssetMock(...args),
}));
// Skip the heavy image canvas pipeline; just pass the file straight through.
vi.mock("@/lib/image/optimizeImageForWeb", async () => {
  const actual = await vi.importActual<typeof import("@/lib/image/optimizeImageForWeb")>(
    "@/lib/image/optimizeImageForWeb",
  );
  return {
    ...actual,
    optimizeImageForWeb: async (file: File) => file,
  };
});

import { useSidebarUserProfile } from "./useSidebarUserProfile";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <RecoilRoot>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </RecoilRoot>
  );
}

function makeFileChangeEvent(file: File | null) {
  // jsdom won't let us set `files` on a real HTMLInputElement, but
  // `handleFileChange` only reads `e.target.files?.[0]` and writes
  // `e.target.value = ""`. A plain object is enough and avoids fighting
  // jsdom's FileList type validation.
  return {
    target: {
      files: file ? ([file] as unknown as FileList) : null,
      value: "stub",
    },
  } as unknown as React.ChangeEvent<HTMLInputElement>;
}

const PNG_FILE = () =>
  new File([new Uint8Array([1, 2, 3])], "logo.png", { type: "image/png" });

beforeEach(() => {
  uploadProfessionalAssetApiMock.mockReset().mockResolvedValue({
    url: "https://r2.example.com/asset.png",
    key: "k",
  });
  uploadUserAvatarApiMock.mockReset().mockResolvedValue({
    url: "https://r2.example.com/avatar.jpg",
    key: "k",
  });
  toastMock.mockReset();
  useAuthMock.mockReset();
  refreshV2SessionAfterProfessionalAssetMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("useSidebarUserProfile.handleFileChange — upload routing", () => {
  it("doctor: routes through uploadProfessionalAssetApi('stamp') and never touches the avatar API", async () => {
    (useAuthMock as Mock).mockReturnValue({ userRole: "doctor" });
    const { result } = renderHook(() => useSidebarUserProfile({ id: "u-1" } as never), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleFileChange(makeFileChangeEvent(PNG_FILE()));
    });

    expect(uploadProfessionalAssetApiMock).toHaveBeenCalledTimes(1);
    expect(uploadProfessionalAssetApiMock.mock.calls[0][0]).toBe("stamp");
    expect(uploadUserAvatarApiMock).not.toHaveBeenCalled();
    expect(refreshV2SessionAfterProfessionalAssetMock).toHaveBeenCalled();
  });

  it("patient: routes through uploadUserAvatarApi and never touches the professional-assets API", async () => {
    (useAuthMock as Mock).mockReturnValue({ userRole: "patient" });
    const { result } = renderHook(() => useSidebarUserProfile({ id: "u-1" } as never), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleFileChange(makeFileChangeEvent(PNG_FILE()));
    });

    expect(uploadUserAvatarApiMock).toHaveBeenCalledTimes(1);
    expect(uploadProfessionalAssetApiMock).not.toHaveBeenCalled();
  });

  it("pharmacist: routes through uploadProfessionalAssetApi('stamp')", async () => {
    (useAuthMock as Mock).mockReturnValue({ userRole: "pharmacist" });
    const { result } = renderHook(() => useSidebarUserProfile({ id: "u-1" } as never), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleFileChange(makeFileChangeEvent(PNG_FILE()));
    });

    expect(uploadProfessionalAssetApiMock).toHaveBeenCalledTimes(1);
    expect(uploadProfessionalAssetApiMock.mock.calls[0][0]).toBe("stamp");
    expect(uploadUserAvatarApiMock).not.toHaveBeenCalled();
    expect(refreshV2SessionAfterProfessionalAssetMock).toHaveBeenCalled();
  });

  it("does nothing when no file was selected (early return, no API calls)", async () => {
    (useAuthMock as Mock).mockReturnValue({ userRole: "patient" });
    const { result } = renderHook(() => useSidebarUserProfile({ id: "u-1" } as never), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleFileChange(makeFileChangeEvent(null));
    });

    expect(uploadUserAvatarApiMock).not.toHaveBeenCalled();
    expect(uploadProfessionalAssetApiMock).not.toHaveBeenCalled();
  });
});
