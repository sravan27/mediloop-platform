/* @vitest-environment jsdom */
/**
 * Frontend PR 4 — page-level tests for /prescriptions/:id/edit.
 *
 * Coverage:
 *   1. Status gating — `signed` prescription hides the forms and the
 *      "Cancel draft" button.
 *   2. Status gating — `draft` prescription shows the edit form, the
 *      add-item form, and the "Cancel draft" button.
 *   3. Adding an item invokes addPrescriptionItem with the correct body.
 *   4. Backend error code on add-item lands under the right field.
 *   5. No pharmacy / payment / delivery CTAs are visible.
 */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockUseAuth = vi.fn();
vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

const mockGetPrescription = vi.fn();
const mockListPrescriptionItems = vi.fn();
const mockAddPrescriptionItem = vi.fn();
const mockUpdatePrescriptionItem = vi.fn();
const mockUpdatePrescriptionDraft = vi.fn();
const mockCancelPrescriptionDraft = vi.fn();

vi.mock("@/services/prescriptionsApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/prescriptionsApi")
  >("@/services/prescriptionsApi");
  return {
    ...actual,
    getPrescription: (...a: unknown[]) => mockGetPrescription(...a),
    listPrescriptionItems: (...a: unknown[]) => mockListPrescriptionItems(...a),
    addPrescriptionItem: (...a: unknown[]) => mockAddPrescriptionItem(...a),
    updatePrescriptionItem: (...a: unknown[]) => mockUpdatePrescriptionItem(...a),
    updatePrescriptionDraft: (...a: unknown[]) =>
      mockUpdatePrescriptionDraft(...a),
    cancelPrescriptionDraft: (...a: unknown[]) =>
      mockCancelPrescriptionDraft(...a),
  };
});

import PrescriptionDraftEditPage from "./PrescriptionDraftEditPage";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function renderPage(id = "rx-1") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/prescriptions/${id}/edit`]}>
        <Routes>
          <Route
            path="/prescriptions/:id/edit"
            element={<PrescriptionDraftEditPage />}
          />
          <Route
            path="/prescriptions/:id"
            element={<div>detail stub</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function rxFixture(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "rx-1",
    countryCode: "FR",
    patientId: "pat-1",
    animalId: null,
    prescriberUserId: "doc-1",
    professionalTenantId: "ten-1",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "draft",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    clinicalContext: null,
    expiresAt: null,
    cancellationReason: null,
    createdAt: "2026-05-01T00:00:00Z",
    updatedAt: "2026-05-01T00:00:00Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockUseAuth.mockReset();
  mockGetPrescription.mockReset();
  mockListPrescriptionItems.mockReset();
  mockAddPrescriptionItem.mockReset();
  mockUpdatePrescriptionItem.mockReset();
  mockUpdatePrescriptionDraft.mockReset();
  mockCancelPrescriptionDraft.mockReset();
});

describe("PrescriptionDraftEditPage — status gating", () => {
  it("hides editing UI when prescription is signed", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockGetPrescription.mockResolvedValue(rxFixture({ status: "signed" }));
    mockListPrescriptionItems.mockResolvedValue([]);
    renderPage();

    await waitFor(() => {
      expect(
        screen.getByText(/already moved past the draft stage/i),
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId("draft-prescription-form")).toBeNull();
    expect(screen.queryByTestId("add-item-form")).toBeNull();
    expect(screen.queryByTestId("open-cancel-modal")).toBeNull();
  });

  it("shows editing UI when prescription is draft", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockGetPrescription.mockResolvedValue(rxFixture({ status: "draft" }));
    mockListPrescriptionItems.mockResolvedValue([]);
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId("draft-prescription-form")).toBeInTheDocument();
    });
    expect(screen.getByTestId("add-item-form")).toBeInTheDocument();
    expect(screen.getByTestId("open-cancel-modal")).toBeInTheDocument();
  });

  it("shows editing UI when prescription is clinically_validated", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockGetPrescription.mockResolvedValue(
      rxFixture({ status: "clinically_validated" }),
    );
    mockListPrescriptionItems.mockResolvedValue([]);
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId("draft-prescription-form")).toBeInTheDocument();
    });
    expect(screen.getByTestId("add-item-form")).toBeInTheDocument();
  });
});

describe("PrescriptionDraftEditPage — add item", () => {
  it("submits the medication form and invokes addPrescriptionItem", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockGetPrescription.mockResolvedValue(rxFixture({ status: "draft" }));
    mockListPrescriptionItems.mockResolvedValue([]);
    mockAddPrescriptionItem.mockResolvedValue({
      id: "it-1",
      prescriptionId: "rx-1",
      medicationName: "Doliprane",
      prescribedQuantity: 1,
      unit: "box",
    });
    renderPage();

    await waitFor(() => screen.getByTestId("add-item-form"));
    fireEvent.change(screen.getByLabelText(/Medication name/i), {
      target: { value: "Doliprane 500 mg" },
    });
    fireEvent.change(screen.getByLabelText(/Medication code/i), {
      target: { value: "3400930000000" },
    });
    fireEvent.change(screen.getByLabelText(/Quantity/i), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add medication/i }));

    await waitFor(() => {
      expect(mockAddPrescriptionItem).toHaveBeenCalledTimes(1);
    });
    expect(mockAddPrescriptionItem.mock.calls[0]![0]).toBe("rx-1");
    expect(mockAddPrescriptionItem.mock.calls[0]![1]).toMatchObject({
      medicationName: "Doliprane 500 mg",
      medicationCode: "3400930000000",
      medicationCodeSystem: "CIP13",
      prescribedQuantity: 1,
      unit: "tablet",
    });
  });

  it("maps invalid_prescribed_quantity to a field error", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockGetPrescription.mockResolvedValue(rxFixture({ status: "draft" }));
    mockListPrescriptionItems.mockResolvedValue([]);
    mockAddPrescriptionItem.mockRejectedValue(
      new PrescriptionsApiError(
        400,
        "invalid_prescribed_quantity",
        "prescribedQuantity must be a positive number.",
      ),
    );
    renderPage();

    await waitFor(() => screen.getByTestId("add-item-form"));
    fireEvent.change(screen.getByLabelText(/Medication name/i), {
      target: { value: "Doliprane" },
    });
    fireEvent.change(screen.getByLabelText(/Medication code/i), {
      target: { value: "3400930000000" },
    });
    fireEvent.change(screen.getByLabelText(/Quantity/i), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add medication/i }));

    await waitFor(() => {
      const e = document.querySelector(
        "[data-error-field=prescribedQuantity]",
      );
      expect(e?.textContent).toMatch(/greater than zero/i);
    });
  });
});

describe("PrescriptionDraftEditPage — edit item", () => {
  it("opens edit dialog and calls updatePrescriptionItem", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockGetPrescription.mockResolvedValue(rxFixture({ status: "draft" }));
    mockListPrescriptionItems.mockResolvedValue([
      {
        id: "it-1",
        prescriptionId: "rx-1",
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP",
        medicationName: "Amoxicillin",
        prescribedQuantity: 30,
        unit: "capsule",
        instructions: null,
        structuredDosage: null,
      },
    ]);
    mockUpdatePrescriptionItem.mockResolvedValue({
      id: "it-1",
      prescribedQuantity: 60,
      unit: "capsule",
    });
    renderPage();

    await waitFor(() => screen.getByTestId("edit-item-it-1"));
    fireEvent.click(screen.getByTestId("edit-item-it-1"));
    await waitFor(() => screen.getByTestId("edit-item-dialog"));

    fireEvent.change(screen.getByLabelText(/Quantity/i), {
      target: { value: "60" },
    });
    fireEvent.click(screen.getByTestId("edit-item-save"));

    await waitFor(() => {
      expect(mockUpdatePrescriptionItem).toHaveBeenCalledWith(
        "rx-1",
        "it-1",
        expect.objectContaining({ prescribedQuantity: 60 }),
      );
    });
  });
});

describe("PrescriptionDraftEditPage — out-of-scope actions are absent", () => {
  it("does not show pharmacy / payment / delivery / sign CTAs on a draft", async () => {
    mockUseAuth.mockReturnValue({ userRole: "doctor", profile: {} });
    mockGetPrescription.mockResolvedValue(rxFixture({ status: "draft" }));
    mockListPrescriptionItems.mockResolvedValue([]);
    renderPage();

    await waitFor(() => screen.getByTestId("draft-prescription-form"));
    const dom = document.body.textContent ?? "";
    expect(dom).not.toMatch(/route to pharmacy/i);
    expect(dom).not.toMatch(/assemble (basket|order)/i);
    expect(dom).not.toMatch(/seal package/i);
    expect(dom).not.toMatch(/pay (now|with stripe)/i);
    expect(dom).not.toMatch(/delivery scan/i);
    expect(dom).not.toMatch(/sign prescription/i);
    expect(dom).not.toMatch(/validate clinically/i);
    // The legacy edit page route is no longer linked.
    const links = Array.from(document.querySelectorAll("a")).map(
      (a) => a.getAttribute("href"),
    );
    expect(links).not.toContain("/edit-prescription/rx-1");
  });
});
