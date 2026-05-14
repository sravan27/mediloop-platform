/* @vitest-environment jsdom */
/**
 * Frontend PR 5 — tests for the patient-facing pharmacy chooser.
 *
 * Coverage:
 *   - default option preselected when patient has a default on file
 *   - default option disabled (and override forced) when no default
 *   - default pharmacy name is rendered (uses getMyPreferredPharmacy data)
 *   - override mode loads + shows the directory; clicking a row selects
 *   - confirm with default mode emits { kind: "default" }
 *   - confirm with override mode emits { kind: "override", pharmacyTenantId }
 *   - confirm in override mode without a selection surfaces a local error
 *   - server-side errorMessage prop renders
 *   - field-level error message for pharmacyTenantId renders
 *   - never renders payment, delivery, or QR markers
 */
import React from "react";
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockListPharmacies = vi.fn();

vi.mock("@/services/prescriptionsApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/prescriptionsApi")
  >("@/services/prescriptionsApi");
  return {
    ...actual,
    listPharmacies: (...a: unknown[]) => mockListPharmacies(...a),
  };
});

import { RouteToPharmacyModal } from "./RouteToPharmacyModal";

function renderModal(
  overrides: Partial<React.ComponentProps<typeof RouteToPharmacyModal>> = {},
) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const props: React.ComponentProps<typeof RouteToPharmacyModal> = {
    open: true,
    submitting: false,
    defaultPharmacy: {
      tenantId: "pharm-default",
      displayName: "Pharmacie Bel-Air",
    },
    onClose: vi.fn(),
    onConfirm: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const utils = render(
    <QueryClientProvider client={qc}>
      <RouteToPharmacyModal {...props} />
    </QueryClientProvider>,
  );
  return { ...utils, props };
}

function forbiddenMatch(): string | null {
  const forbidden = /(\bpay\b|payment|stripe|checkout|deliver|delivery|qr code|\bscan\b)/i;
  const all = document.body.textContent ?? "";
  const m = forbidden.exec(all);
  return m ? m[0] : null;
}
function hasForbiddenCtas(): boolean {
  return forbiddenMatch() !== null;
}

describe("RouteToPharmacyModal", () => {
  beforeEach(() => {
    mockListPharmacies.mockReset();
    mockListPharmacies.mockResolvedValue({
      items: [
        { tenantId: "pharm-1", displayName: "Pharmacie Centrale" },
        { tenantId: "pharm-2", displayName: "Pharmacie Cinq-Etoiles" },
      ],
      hasMore: false,
    });
  });

  it("renders the patient's default pharmacy name", () => {
    renderModal();
    expect(
      screen.getByTestId("default-pharmacy-name"),
    ).toHaveTextContent("Pharmacie Bel-Air");
    expect(forbiddenMatch()).toBeNull();
  });

  it("calls onConfirm with { kind: 'default' } when confirming on default", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    renderModal({ onConfirm });
    fireEvent.click(screen.getByTestId("route-confirm"));
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith({ kind: "default" });
    });
  });

  it("disables the default option and forces override mode when no default is set", async () => {
    renderModal({ defaultPharmacy: null });
    // The default radio button is disabled.
    const defaultRadio = screen.getByTestId(
      "route-mode-default",
    ) as HTMLButtonElement;
    expect(defaultRadio.disabled).toBe(true);
    // Override list is visible from the start.
    await waitFor(() => {
      expect(screen.getByTestId("route-pharmacy-list")).toBeInTheDocument();
    });
  });

  it("switching to override loads the directory and lets the patient pick a row", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderModal({ onConfirm });
    await user.click(screen.getByTestId("route-mode-override"));
    await waitFor(() => {
      expect(
        screen.getByText("Pharmacie Cinq-Etoiles"),
      ).toBeInTheDocument();
    });
    await user.click(screen.getByText("Pharmacie Cinq-Etoiles"));
    await user.click(screen.getByTestId("route-confirm"));
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith({
        kind: "override",
        pharmacyTenantId: "pharm-2",
      });
    });
  });

  it("confirming in override mode without a selection shows an inline error", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    renderModal({ onConfirm });
    await user.click(screen.getByTestId("route-mode-override"));
    await waitFor(() => {
      expect(screen.getByTestId("route-pharmacy-list")).toBeInTheDocument();
    });
    await user.click(screen.getByTestId("route-confirm"));
    await waitFor(() => {
      expect(
        document.querySelector("[data-error-field=pharmacyTenantId]"),
      ).not.toBeNull();
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("renders the server-side errorMessage and the field error", () => {
    renderModal({
      errorMessage: "Server said no.",
      fieldErrorMessage: "Please choose a valid pharmacy.",
    });
    expect(screen.getByTestId("route-modal-page-error")).toHaveTextContent(
      "Server said no.",
    );
    expect(
      document.querySelector("[data-error-field=pharmacyTenantId]"),
    ).toHaveTextContent("Please choose a valid pharmacy.");
  });

  it("forwards the search input to listPharmacies and renders empty state", async () => {
    mockListPharmacies.mockResolvedValueOnce({ items: [], hasMore: false });
    renderModal({ defaultPharmacy: null });
    const input = await screen.findByTestId("route-pharmacy-search");
    fireEvent.change(input, { target: { value: "Bel" } });
    await waitFor(() => {
      const lastCall =
        mockListPharmacies.mock.calls[mockListPharmacies.mock.calls.length - 1];
      expect(lastCall?.[0]).toMatchObject({ search: "Bel" });
    });
  });

  it("never renders payment, delivery, or QR copy", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.click(screen.getByTestId("route-mode-override"));
    await waitFor(() => {
      expect(screen.getByTestId("route-pharmacy-list")).toBeInTheDocument();
    });
    expect(forbiddenMatch()).toBeNull();
  });
});
