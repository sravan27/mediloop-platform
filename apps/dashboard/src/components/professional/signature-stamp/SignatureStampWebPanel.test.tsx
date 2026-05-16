/* @vitest-environment jsdom */
import React from "react";
import { beforeAll, describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecoilRoot } from "recoil";
import SignatureStampWebPanel from "./SignatureStampWebPanel";
import { UserRole } from "@/types/role";

const uploadProfessionalAssetApi = vi.fn();
const refreshV2SessionAfterProfessionalAsset = vi.fn();

vi.mock("@/services/professionalAssetsApi", () => ({
  uploadProfessionalAssetApi: (...a: unknown[]) => uploadProfessionalAssetApi(...a),
}));

vi.mock("@/hooks/auth/refreshV2SessionAfterProfessionalAsset", () => ({
  refreshV2SessionAfterProfessionalAsset: (...a: unknown[]) =>
    refreshV2SessionAfterProfessionalAsset(...a),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: vi.fn(),
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    profile: {
      id: "u1",
      full_name: "Dr Test",
      address: "1 Rue",
      city: "Lux",
      doctor_logo_url: null,
      doctor_signature_url: null,
    },
  }),
}));

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

function renderPanel(role: UserRole.Doctor | UserRole.Pharmacist = UserRole.Doctor) {
  return render(
    <RecoilRoot>
      <SignatureStampWebPanel userRole={role} />
    </RecoilRoot>,
  );
}

describe("SignatureStampWebPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    uploadProfessionalAssetApi.mockResolvedValue({ url: "https://r2/s.png", key: "k" });
    refreshV2SessionAfterProfessionalAsset.mockResolvedValue(undefined);

    // jsdom does not implement canvas.toBlob; stamp save hangs without this.
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (
      this: HTMLCanvasElement,
      callback: BlobCallback | null,
      type?: string,
    ) {
      callback?.(new Blob(["stamp"], { type: type ?? "image/png" }));
    });
  });

  it("renders signature and stamp tabs", () => {
    renderPanel();
    expect(screen.getByRole("tab", { name: /Signature/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Stamp/i })).toBeInTheDocument();
    expect(screen.getByText(/Draw your signature below/i)).toBeInTheDocument();
  });

  it("switches to stamp tab and shows shape choices", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByRole("tab", { name: /Stamp/i }));
    expect(await screen.findByText("Stamp information")).toBeInTheDocument();
    expect(screen.getByText("Circular")).toBeInTheDocument();
    expect(screen.getByText("Rectangular")).toBeInTheDocument();
  });

  it("uploads generated stamp on save stamp", async () => {
      const user = userEvent.setup();
      renderPanel();
      await user.click(screen.getByRole("tab", { name: /Stamp/i }));
      const save = await screen.findByRole("button", { name: /Save stamp/i });
      await user.click(save);
      await waitFor(() => {
        expect(uploadProfessionalAssetApi).toHaveBeenCalledWith(
          "stamp",
          expect.any(File),
        );
      });
  });
});
