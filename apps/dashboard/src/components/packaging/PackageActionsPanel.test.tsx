/* @vitest-environment jsdom */
/**
 * Frontend PR 7 — `PackageActionsPanel` integration tests.
 *
 * Pins the CTA-visibility matrix:
 *   - created          → "Seal package" CTA visible
 *   - sealed, fresh QR → no CTA, no QR (read endpoint never returns
 *                       the token; nothing to surface)
 *   - sealed, expired QR, courier hasn't picked yet
 *                      → "Re-seal package" CTA visible
 *   - sealed, expired QR, courier picked up
 *                      → no CTA (backend rejects the seal anyway)
 *
 * Plus the seal happy-path:
 *   - clicking "Seal package" opens the confirmation modal
 *   - confirming calls the API and shows the one-time QR panel
 *   - "Acknowledge & hide" clears the QR from screen
 *   - the raw token is never written to local/session storage
 *
 * Plus the seal error path:
 *   - a 409 `package_already_sealed` surfaces the mapped message
 *     inside the modal.
 */
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";

vi.mock("@/services/packagingApi", async () => {
  return {
    sealPharmacyPackage: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { PackageActionsPanel } from "./PackageActionsPanel";
import { sealPharmacyPackage } from "@/services/packagingApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

const PKG_BASE = {
  id: "pkg-1",
  orderId: "order-1",
  pharmacyTenantId: "pharm-1",
  packageReference: "MED-001",
  status: "created" as const,
  packedByUserId: null,
  sealedAt: null,
  tamperEvidentSealCode: null,
  temperatureRequirement: "ambient" as const,
  metadata: {},
  createdAt: "2026-05-14T08:00:00.000Z",
  updatedAt: "2026-05-14T08:00:00.000Z",
};

function makeData(opts: {
  pkgStatus?: "created" | "sealed";
  delivery?: null | {
    status: string;
    tokenExpiresAt: string;
  };
}) {
  return {
    package: { ...PKG_BASE, status: opts.pkgStatus ?? "created" },
    delivery: opts.delivery == null
      ? null
      : {
        id: "del-1",
        packageId: "pkg-1",
        status: opts.delivery.status,
        recipientType: "patient",
        recipientName: null,
        tokenExpiresAt: opts.delivery.tokenExpiresAt,
        pickedUpAt: null,
        deliveredAt: null,
        failedAt: null,
        deliveryProviderId: null,
        metadata: {},
      },
  } as Parameters<typeof PackageActionsPanel>[0]["data"];
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(sealPharmacyPackage).mockReset();
});

afterEach(() => {
  cleanup();
});

describe("PackageActionsPanel", () => {
  // --------------------------------------------------------------
  // visibility matrix
  // --------------------------------------------------------------

  it("shows the 'Seal package' CTA when package is `created`", () => {
    render(
      <PackageActionsPanel
        packageId="pkg-1"
        data={makeData({ pkgStatus: "created", delivery: null })}
      />,
    );
    expect(screen.getByTestId("open-seal-modal").textContent ?? "").toMatch(
      /seal package/i,
    );
  });

  it("hides any CTA when package is sealed AND token is still fresh", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    render(
      <PackageActionsPanel
        packageId="pkg-1"
        data={makeData({
          pkgStatus: "sealed",
          delivery: {
            status: "pending_assignment",
            tokenExpiresAt: future,
          },
        })}
      />,
    );
    expect(screen.queryByTestId("open-seal-modal")).toBeNull();
  });

  it("shows 'Re-seal package' when token is expired and delivery is pending_assignment", () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    render(
      <PackageActionsPanel
        packageId="pkg-1"
        data={makeData({
          pkgStatus: "sealed",
          delivery: { status: "pending_assignment", tokenExpiresAt: past },
        })}
      />,
    );
    const btn = screen.getByTestId("open-seal-modal");
    expect(btn.textContent ?? "").toMatch(/re-seal package/i);
  });

  it("hides any CTA when token expired but delivery has been picked up", () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    render(
      <PackageActionsPanel
        packageId="pkg-1"
        data={makeData({
          pkgStatus: "sealed",
          delivery: { status: "picked_up", tokenExpiresAt: past },
        })}
      />,
    );
    expect(screen.queryByTestId("open-seal-modal")).toBeNull();
  });

  // --------------------------------------------------------------
  // seal happy path
  // --------------------------------------------------------------

  it("seal happy path surfaces the one-time QR and never persists it", async () => {
    vi.mocked(sealPharmacyPackage).mockResolvedValue({
      package: { ...PKG_BASE, status: "sealed" } as never,
      delivery: { id: "del-1" } as never,
      rawToken: "secret-RAW-TOKEN-1234567890",
      qrPayload: "mediloop:deliver:secret-payload-xyz",
      tokenExpiresAt: "2026-06-01T00:00:00.000Z",
    });

    const onMutated = vi.fn();
    render(
      <PackageActionsPanel
        packageId="pkg-1"
        data={makeData({ pkgStatus: "created", delivery: null })}
        onMutated={onMutated}
      />,
    );

    fireEvent.click(screen.getByTestId("open-seal-modal"));
    expect(screen.getByTestId("seal-confirmation-modal")).toBeTruthy();

    fireEvent.change(screen.getByTestId("seal-code-input"), {
      target: { value: "SEAL-42" },
    });
    fireEvent.click(screen.getByTestId("seal-confirm"));

    await waitFor(() => {
      expect(screen.getByTestId("one-time-qr-panel")).toBeTruthy();
    });
    expect(sealPharmacyPackage).toHaveBeenCalledWith("pkg-1", {
      tamperEvidentSealCode: "SEAL-42",
    });
    expect(onMutated).toHaveBeenCalled();

    // Privacy: the secret token is in the DOM, but absolutely NOT
    // in any web-storage bucket.
    for (let i = 0; i < localStorage.length; i++) {
      const v = localStorage.getItem(localStorage.key(i)!) ?? "";
      expect(v).not.toContain("secret-RAW-TOKEN-1234567890");
      expect(v).not.toContain("secret-payload-xyz");
    }
    for (let i = 0; i < sessionStorage.length; i++) {
      const v = sessionStorage.getItem(sessionStorage.key(i)!) ?? "";
      expect(v).not.toContain("secret-RAW-TOKEN-1234567890");
      expect(v).not.toContain("secret-payload-xyz");
    }

    // Acknowledge hides the QR panel.
    fireEvent.click(screen.getByTestId("acknowledge-qr"));
    await waitFor(() => {
      expect(screen.queryByTestId("one-time-qr-panel")).toBeNull();
    });
  });

  // --------------------------------------------------------------
  // seal error path
  // --------------------------------------------------------------

  it("renders the mapped error inside the modal on failure", async () => {
    vi.mocked(sealPharmacyPackage).mockRejectedValue(
      new PrescriptionsApiError(409, "package_already_sealed", "Already sealed."),
    );

    render(
      <PackageActionsPanel
        packageId="pkg-1"
        data={makeData({ pkgStatus: "created", delivery: null })}
      />,
    );

    fireEvent.click(screen.getByTestId("open-seal-modal"));
    fireEvent.click(screen.getByTestId("seal-confirm"));

    await waitFor(() => {
      expect(screen.getByTestId("seal-modal-error").textContent ?? "").toMatch(
        /already sealed/i,
      );
    });

    // The QR panel must NOT appear when the seal failed.
    expect(screen.queryByTestId("one-time-qr-panel")).toBeNull();
  });
});
