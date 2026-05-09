/* @vitest-environment jsdom */
/**
 * AvatarUpload routing tests (Slice 7a → 7b).
 *
 * Stamp / signature / pharmacy logo use `uploadProfessionalAssetApi`;
 * pharmacy logo (pharmacist + "logo" label) uses asset type `stamp`
 * (`pharmacist_stamp_r2_key`). Headshots use `uploadUserAvatarApi`.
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
import { render, fireEvent, waitFor } from "@testing-library/react";
import { RecoilRoot } from "recoil";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const {
  uploadProfessionalAssetApiMock,
  uploadUserAvatarApiMock,
  toastMock,
  useAuthMock,
} = vi.hoisted(() => ({
  uploadProfessionalAssetApiMock: vi.fn(),
  uploadUserAvatarApiMock: vi.fn(),
  toastMock: vi.fn(),
  useAuthMock: vi.fn(),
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
vi.mock("@/lib/image/optimizeImageForWeb", async () => {
  const actual = await vi.importActual<typeof import("@/lib/image/optimizeImageForWeb")>(
    "@/lib/image/optimizeImageForWeb",
  );
  return {
    ...actual,
    optimizeImageForWeb: async (file: File) => file,
  };
});
// Webcam + lucide icons aren't material to upload routing; let them render
// natively. They mount fine in jsdom.

import AvatarUpload from "./AvatarUpload";

function renderWithProviders(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <RecoilRoot>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </RecoilRoot>,
  );
}

const PNG_FILE = () =>
  new File([new Uint8Array([1, 2, 3])], "asset.png", { type: "image/png" });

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
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
});

function findFileInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement | null;
  if (!input) throw new Error("file input not found");
  return input;
}

describe("AvatarUpload — professional asset routing", () => {
  it("stamp label routes through uploadProfessionalAssetApi('stamp')", async () => {
    (useAuthMock as Mock).mockReturnValue({
      userRole: "doctor",
      user: { id: "u-1" },
      profile: { id: "u-1" },
    });

    const { container } = renderWithProviders(
      <AvatarUpload
        currentAvatarUrl={null}
        onAvatarUpdate={() => {}}
        label="Stamp"
      />,
    );

    fireEvent.change(findFileInput(container), {
      target: { files: [PNG_FILE()] },
    });

    await waitFor(() => {
      expect(uploadProfessionalAssetApiMock).toHaveBeenCalledTimes(1);
    });
    expect(uploadProfessionalAssetApiMock.mock.calls[0][0]).toBe("stamp");
    expect(uploadUserAvatarApiMock).not.toHaveBeenCalled();
  });

  it("signature label routes through uploadProfessionalAssetApi('signature')", async () => {
    (useAuthMock as Mock).mockReturnValue({
      userRole: "doctor",
      user: { id: "u-1" },
      profile: { id: "u-1" },
    });

    const { container } = renderWithProviders(
      <AvatarUpload
        currentAvatarUrl={null}
        onAvatarUpdate={() => {}}
        label="Signature"
      />,
    );

    fireEvent.change(findFileInput(container), {
      target: { files: [PNG_FILE()] },
    });

    await waitFor(() => {
      expect(uploadProfessionalAssetApiMock).toHaveBeenCalledTimes(1);
    });
    expect(uploadProfessionalAssetApiMock.mock.calls[0][0]).toBe("signature");
    expect(uploadUserAvatarApiMock).not.toHaveBeenCalled();
  });

  it("pharmacist + logo label routes through uploadProfessionalAssetApi('stamp')", async () => {
    (useAuthMock as Mock).mockReturnValue({
      userRole: "pharmacist",
      user: { id: "u-1" },
      profile: { id: "u-1" },
    });

    const { container } = renderWithProviders(
      <AvatarUpload
        currentAvatarUrl={null}
        onAvatarUpdate={() => {}}
        label="Pharmacy Logo"
      />,
    );

    fireEvent.change(findFileInput(container), {
      target: { files: [PNG_FILE()] },
    });

    await waitFor(() => {
      expect(uploadProfessionalAssetApiMock).toHaveBeenCalledTimes(1);
    });
    expect(uploadProfessionalAssetApiMock.mock.calls[0][0]).toBe("stamp");
    expect(uploadUserAvatarApiMock).not.toHaveBeenCalled();
  });
});
