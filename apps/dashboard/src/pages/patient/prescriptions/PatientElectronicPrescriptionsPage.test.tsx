/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockListPrescriptions = vi.fn();

vi.mock("@/services/prescriptionsApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/prescriptionsApi")
  >("@/services/prescriptionsApi");
  return {
    ...actual,
    listPrescriptions: (...args: unknown[]) => mockListPrescriptions(...args),
  };
});

import PatientElectronicPrescriptionsPage from "./PatientElectronicPrescriptionsPage";

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/patient/prescriptions/electronic"]}>
        <PatientElectronicPrescriptionsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PatientElectronicPrescriptionsPage", () => {
  it("lists patient e-prescriptions with prescriber column", async () => {
    mockListPrescriptions.mockResolvedValue({
      items: [
        {
          id: "rx-1",
          countryCode: "LU",
          patientId: "pat-1",
          animalId: null,
          prescriberUserId: "doc-1",
          professionalTenantId: "ten-1",
          createdByMembershipId: null,
          prescriberType: "doctor",
          prescriptionType: "normal",
          recurrenceType: "one_off",
          status: "signed",
          secureControlStatus: "not_secure",
          officialSystemStatus: "not_submitted",
          clinicalContext: null,
          officialPrescriptionId: null,
          officialPrescriptionQrPayloadRef: null,
          signedDocumentFileId: null,
          expiresAt: null,
          signedAt: "2026-01-15T10:00:00.000Z",
          cancelledAt: null,
          cancellationReason: null,
          createdAt: "2026-01-15T09:00:00.000Z",
          updatedAt: "2026-01-15T10:00:00.000Z",
          prescriberDisplayName: "Dr. Alice Martin",
        },
      ],
      nextCursor: null,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Dr. Alice Martin")).toBeInTheDocument();
    });
    expect(screen.getByTestId("patient-electronic-prescriptions")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Prescriber" })).toBeInTheDocument();
    expect(screen.queryByText("New")).toBeNull();
  });

  it("shows empty state when no prescriptions exist", async () => {
    mockListPrescriptions.mockResolvedValue({ items: [], nextCursor: null });
    renderPage();

    await waitFor(() => {
      expect(screen.getByText("No e-prescriptions yet")).toBeInTheDocument();
    });
  });
});
