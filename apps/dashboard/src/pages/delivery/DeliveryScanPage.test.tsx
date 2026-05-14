/* @vitest-environment jsdom */
/**
 * Frontend PR 7 — `/delivery/scan` page tests.
 *
 *   1. Successful pickup scan → minimal scan result rendered;
 *      the QR token is cleared from the input so the next scan
 *      doesn't accidentally re-send it.
 *   2. Token expired (`token_expired`) → mapped error visible,
 *      no scan result card.
 *   3. Duplicate scan (`delivery_delivered`) → mapped error
 *      visible, no scan result card.
 *   4. Whole-page no-leakage check: medication / diagnosis /
 *      patient-address / order-amount / official-prescription
 *      wording is never present.
 *   5. Provider key + token are never written to localStorage /
 *      sessionStorage.
 */
import React from "react";
import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  afterEach,
} from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

beforeAll(() => {
  // Radix's RadioGroup uses `useSize` which needs ResizeObserver.
  // jsdom doesn't ship one — stub it like the other Radix-heavy
  // tests in this repo do.
  (globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver =
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
});

const mockPostDeliveryScan = vi.fn();

vi.mock("@/services/packagingApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/packagingApi")
  >("@/services/packagingApi");
  return {
    ...actual,
    postDeliveryScan: (...a: unknown[]) => mockPostDeliveryScan(...a),
  };
});

import DeliveryScanPage from "./DeliveryScanPage";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/delivery/scan"]}>
      <DeliveryScanPage />
    </MemoryRouter>,
  );
}

const FORBIDDEN_LEAKS =
  /diagnosis|medication name|patient address|patient phone|prescription items|official prescription|total amount|amount due|stripe checkout/i;

beforeEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  mockPostDeliveryScan.mockReset();
});

afterEach(() => {
  cleanup();
});

async function fillCommon() {
  fireEvent.change(screen.getByTestId("provider-key"), {
    target: { value: "driver-secret-key" },
  });
  fireEvent.change(screen.getByTestId("qr-token"), {
    target: { value: "tok-abc-123" },
  });
}

describe("DeliveryScanPage", () => {
  it("submits a pickup scan and renders the minimal result", async () => {
    mockPostDeliveryScan.mockResolvedValue({
      packageReference: "MED-001",
      deliveryStatus: "picked_up",
      recipientType: "patient",
      recipientName: null,
      transitionedAt: "2026-05-14T11:00:00.000Z",
    });

    renderPage();
    await fillCommon();
    fireEvent.click(screen.getByTestId("intent-pickup"));
    fireEvent.click(screen.getByTestId("scan-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("scan-result")).toBeTruthy();
    });
    expect(
      screen.getByTestId("result-package-reference").textContent ?? "",
    ).toBe("MED-001");
    expect(screen.getByTestId("result-status").textContent ?? "").toMatch(
      /picked up/i,
    );

    // Provider call shape (raw token + intent only on pickup).
    expect(mockPostDeliveryScan).toHaveBeenCalledWith(
      "driver-secret-key",
      expect.objectContaining({
        token: "tok-abc-123",
        intent: "pickup",
        failureReason: null,
      }),
    );

    // The token input is wiped, so re-clicking submit would re-validate.
    expect((screen.getByTestId("qr-token") as HTMLInputElement).value).toBe(
      "",
    );
    // The provider-key input is intentionally KEPT so the driver
    // doesn't have to re-paste it between scans.
    expect(
      (screen.getByTestId("provider-key") as HTMLInputElement).value,
    ).toBe("driver-secret-key");

    expect(document.body.textContent ?? "").not.toMatch(FORBIDDEN_LEAKS);
  });

  it("surfaces the mapped error for `token_expired`", async () => {
    mockPostDeliveryScan.mockRejectedValue(
      new PrescriptionsApiError(409, "token_expired", "Expired."),
    );

    renderPage();
    await fillCommon();
    fireEvent.click(screen.getByTestId("scan-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("scan-error").textContent ?? "").toMatch(
        /token has expired/i,
      );
    });
    expect(screen.queryByTestId("scan-result")).toBeNull();
  });

  it("surfaces the mapped error for a duplicate delivery scan", async () => {
    mockPostDeliveryScan.mockRejectedValue(
      new PrescriptionsApiError(409, "delivery_delivered", "Already."),
    );

    renderPage();
    await fillCommon();
    fireEvent.click(screen.getByTestId("scan-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("scan-error").textContent ?? "").toMatch(
        /already been delivered/i,
      );
    });
    expect(screen.queryByTestId("scan-result")).toBeNull();
  });

  it("does NOT persist the provider key or token in browser storage", async () => {
    mockPostDeliveryScan.mockResolvedValue({
      packageReference: "MED-001",
      deliveryStatus: "delivered",
      recipientType: "patient",
      recipientName: "Jane",
      transitionedAt: "2026-05-14T11:00:00.000Z",
    });
    renderPage();
    await fillCommon();
    fireEvent.click(screen.getByTestId("scan-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("scan-result")).toBeTruthy();
    });
    for (let i = 0; i < localStorage.length; i++) {
      const v = localStorage.getItem(localStorage.key(i)!) ?? "";
      expect(v).not.toContain("driver-secret-key");
      expect(v).not.toContain("tok-abc-123");
    }
    for (let i = 0; i < sessionStorage.length; i++) {
      const v = sessionStorage.getItem(sessionStorage.key(i)!) ?? "";
      expect(v).not.toContain("driver-secret-key");
      expect(v).not.toContain("tok-abc-123");
    }
  });

  it("does not render any 'official prescription QR' or medical fields anywhere on the page", async () => {
    mockPostDeliveryScan.mockResolvedValue({
      packageReference: "MED-001",
      deliveryStatus: "delivered",
      recipientType: "trusted_person",
      recipientName: "Neighbour",
      transitionedAt: "2026-05-14T11:00:00.000Z",
    });
    renderPage();
    await fillCommon();
    fireEvent.click(screen.getByTestId("scan-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("scan-result")).toBeTruthy();
    });
    expect(document.body.textContent ?? "").not.toMatch(FORBIDDEN_LEAKS);
    // Explicit: there is no QR-code rendered on the driver page.
    expect(screen.queryByTestId("one-time-qr-svg")).toBeNull();
  });

  it("blocks submit when the provider key or token are blank", async () => {
    renderPage();
    fireEvent.click(screen.getByTestId("scan-submit"));
    await waitFor(() => {
      expect(screen.getByTestId("scan-error").textContent ?? "").toMatch(
        /delivery-provider key/i,
      );
    });
    expect(mockPostDeliveryScan).not.toHaveBeenCalled();
  });
});
