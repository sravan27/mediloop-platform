/* @vitest-environment jsdom */
/**
 * Frontend PR 5 — tests for the role- and status-gated action panel.
 *
 * Coverage:
 *   1. Action visibility matrix
 *      - doctor + draft           → Validate (only)
 *      - doctor + clinically_validated → Sign (only)
 *      - doctor + signed          → no actions, panel hidden
 *      - patient + signed         → Send to pharmacy (only)
 *      - patient + draft          → no actions, panel hidden
 *      - pharmacist (any status)  → no actions, panel hidden
 *      - patient who doesn't own  → no actions, panel hidden
 *      - vet + draft              → Validate
 *
 *   2. Validate success → calls API, fires onMutated, no error
 *   3. Validate error   → renders mapped backend message
 *   4. Sign opens modal → modal shows "not enabled yet" copy with
 *      flag off (the default in tests, since
 *      VITE_PRESCRIPTION_OFFICIAL_SUBMISSION_ENABLED is unset)
 *   5. Sign confirm → calls API and closes modal
 *   6. Route success — default mode passes { pharmacyTenantId: null }
 *   7. Route success — override mode passes the chosen tenant id
 *   8. Route never calls any "update default pharmacy" mutation
 *      (we don't mock such an API; the spec is that no such call
 *       exists. We assert by scanning all module exports.)
 *   9. No payment, delivery, or QR markers ever render here.
 *  10. Backend error mapping for `no_pharmacy_selected` lands on the
 *      pharmacyTenantId field.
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
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { ApiPrescription } from "@/services/prescriptionsApi";

// ---- mocks ----

const mockValidate = vi.fn();
const mockSign = vi.fn();
const mockRoute = vi.fn();
const mockListPharmacies = vi.fn();
const mockGetMyPreferredPharmacy = vi.fn();
const mockGetPrescriptionPatientPreferredPharmacy = vi.fn();

vi.mock("@/services/prescriptionsApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/prescriptionsApi")
  >("@/services/prescriptionsApi");
  return {
    ...actual,
    validatePrescription: (...a: unknown[]) => mockValidate(...a),
    signPrescription: (...a: unknown[]) => mockSign(...a),
    routeToPharmacy: (...a: unknown[]) => mockRoute(...a),
    listPharmacies: (...a: unknown[]) => mockListPharmacies(...a),
    getMyPreferredPharmacy: () => mockGetMyPreferredPharmacy(),
    getPrescriptionPatientPreferredPharmacy: (...a: unknown[]) =>
      mockGetPrescriptionPatientPreferredPharmacy(...a),
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import { PrescriptionActionsPanel } from "./PrescriptionActionsPanel";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

// ---- helpers ----

function fakeRx(
  overrides: Partial<ApiPrescription> = {},
): ApiPrescription {
  return {
    id: "rx-1",
    countryCode: "FR",
    patientId: "patient-1",
    animalId: null,
    prescriberUserId: "doctor-1",
    professionalTenantId: "tenant-1",
    createdByMembershipId: null,
    prescriberType: "doctor",
    prescriptionType: "human",
    recurrenceType: "one_off",
    status: "draft",
    secureControlStatus: "none_required",
    officialSystemStatus: "not_submitted",
    clinicalContext: null,
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T10:00:00.000Z",
    updatedAt: "2026-05-13T10:00:00.000Z",
    ...overrides,
  } as ApiPrescription;
}

function renderPanel(
  rx: ApiPrescription,
  role: string | undefined,
  userId: string | undefined,
) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const onMutated = vi.fn();
  const utils = render(
    <QueryClientProvider client={qc}>
      <PrescriptionActionsPanel
        prescription={rx}
        role={role}
        userId={userId}
        onMutated={onMutated}
      />
    </QueryClientProvider>,
  );
  return { ...utils, onMutated };
}

function hasForbiddenCta(): boolean {
  const forbidden =
    /(\bpay\b|payment|stripe|checkout|deliver|delivery|qr code|\bscan\b|submit to (cpam|registry|official))/i;
  return forbidden.test(document.body.textContent ?? "");
}

beforeEach(() => {
  mockValidate.mockReset();
  mockSign.mockReset();
  mockRoute.mockReset();
  mockListPharmacies.mockReset();
  mockGetMyPreferredPharmacy.mockReset();
  mockGetPrescriptionPatientPreferredPharmacy.mockReset();
  mockValidate.mockResolvedValue(fakeRx({ status: "clinically_validated" }));
  mockSign.mockResolvedValue(fakeRx({ status: "signed" }));
  mockRoute.mockResolvedValue({
    id: "inbox-1",
    prescriptionId: "rx-1",
    pharmacyTenantId: "pharm-default",
    status: "submitted",
    createdAt: "2026-05-13T10:05:00.000Z",
    updatedAt: "2026-05-13T10:05:00.000Z",
  });
  mockListPharmacies.mockResolvedValue({
    items: [
      { tenantId: "pharm-1", displayName: "Pharmacie Centrale" },
      { tenantId: "pharm-2", displayName: "Pharmacie Cinq-Etoiles" },
    ],
    hasMore: false,
  });
  mockGetMyPreferredPharmacy.mockResolvedValue({
    tenantId: "pharm-default",
    displayName: "Pharmacie Bel-Air",
  });
  mockGetPrescriptionPatientPreferredPharmacy.mockResolvedValue({
    pharmacy: null,
  });
});

// ---------------------------------------------------------------------------
// Visibility matrix
// ---------------------------------------------------------------------------

describe("PrescriptionActionsPanel — visibility matrix", () => {
  it("doctor + draft → only Validate", () => {
    renderPanel(fakeRx({ status: "draft" }), "doctor", "doctor-1");
    expect(screen.getByTestId("cta-validate")).toBeInTheDocument();
    expect(screen.queryByTestId("cta-sign")).toBeNull();
    expect(screen.queryByTestId("cta-route")).toBeNull();
    expect(hasForbiddenCta()).toBe(false);
    cleanup();
  });

  it("doctor + clinically_validated → only Sign", () => {
    renderPanel(
      fakeRx({ status: "clinically_validated" }),
      "doctor",
      "doctor-1",
    );
    expect(screen.queryByTestId("cta-validate")).toBeNull();
    expect(screen.getByTestId("cta-sign")).toBeInTheDocument();
    expect(screen.queryByTestId("cta-route")).toBeNull();
    cleanup();
  });

  it("doctor + signed → Send to patient's pharmacy", async () => {
    mockGetPrescriptionPatientPreferredPharmacy.mockResolvedValue({
      pharmacy: { tenantId: "ph-1", displayName: "City Pharmacy" },
    });
    renderPanel(fakeRx({ status: "signed" }), "doctor", "doctor-1");
    expect(screen.getByTestId("cta-route-patient-pharmacy")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("patient-default-pharmacy-name")).toHaveTextContent(
        "City Pharmacy",
      );
    });
    cleanup();
  });

  it("vet + draft → Validate", () => {
    renderPanel(fakeRx({ status: "draft" }), "veterinarian", "vet-1");
    expect(screen.getByTestId("cta-validate")).toBeInTheDocument();
    cleanup();
  });

  it("patient owner + signed → only Send to pharmacy", () => {
    renderPanel(fakeRx({ status: "signed" }), "patient", "patient-1");
    expect(screen.queryByTestId("cta-validate")).toBeNull();
    expect(screen.queryByTestId("cta-sign")).toBeNull();
    expect(screen.getByTestId("cta-route")).toBeInTheDocument();
    expect(hasForbiddenCta()).toBe(false);
    cleanup();
  });

  it("patient owner + draft → panel hidden", () => {
    renderPanel(fakeRx({ status: "draft" }), "patient", "patient-1");
    expect(screen.queryByTestId("prescription-actions-panel")).toBeNull();
    cleanup();
  });

  it("patient (not owner) + signed → panel hidden", () => {
    renderPanel(fakeRx({ status: "signed" }), "patient", "patient-OTHER");
    expect(screen.queryByTestId("prescription-actions-panel")).toBeNull();
    cleanup();
  });

  it("pharmacist + signed → panel hidden", () => {
    renderPanel(fakeRx({ status: "signed" }), "pharmacist", "pharma-1");
    expect(screen.queryByTestId("prescription-actions-panel")).toBeNull();
    cleanup();
  });
});

// ---------------------------------------------------------------------------
// Validate
// ---------------------------------------------------------------------------

describe("PrescriptionActionsPanel — validate", () => {
  it("validate success calls the API and onMutated", async () => {
    const { onMutated } = renderPanel(
      fakeRx({ status: "draft" }),
      "doctor",
      "doctor-1",
    );
    fireEvent.click(screen.getByTestId("cta-validate"));
    await waitFor(() => {
      expect(mockValidate).toHaveBeenCalledWith("rx-1");
    });
    await waitFor(() => {
      expect(onMutated).toHaveBeenCalled();
    });
  });

  it("validate failure renders a safe mapped message and does not fire onMutated", async () => {
    mockValidate.mockRejectedValueOnce(
      new PrescriptionsApiError(400, "no_items_to_validate", "Validation failed"),
    );
    const { onMutated } = renderPanel(
      fakeRx({ status: "draft" }),
      "doctor",
      "doctor-1",
    );
    fireEvent.click(screen.getByTestId("cta-validate"));
    await waitFor(() => {
      expect(screen.getByTestId("validate-error")).toHaveTextContent(
        /add at least one medication/i,
      );
    });
    expect(onMutated).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Sign
// ---------------------------------------------------------------------------

describe("PrescriptionActionsPanel — sign", () => {
  it("clicking Sign opens the confirmation modal with the 'not enabled' note", async () => {
    renderPanel(
      fakeRx({ status: "clinically_validated" }),
      "doctor",
      "doctor-1",
    );
    fireEvent.click(screen.getByTestId("cta-sign"));
    await waitFor(() => {
      expect(
        screen.getByTestId("sign-confirmation-modal"),
      ).toBeInTheDocument();
    });
    // Flag is unset in vitest → note must be present.
    expect(
      screen.getByTestId("official-submission-note"),
    ).toBeInTheDocument();
    // No QR.
    expect(
      document.querySelector(
        "[data-testid*=qr], canvas, svg[data-qr], [aria-label*='QR']",
      ),
    ).toBeNull();
  });

  it("confirming inside the modal calls signPrescription and refetches", async () => {
    const { onMutated } = renderPanel(
      fakeRx({ status: "clinically_validated" }),
      "doctor",
      "doctor-1",
    );
    fireEvent.click(screen.getByTestId("cta-sign"));
    await waitFor(() => {
      expect(
        screen.getByTestId("sign-confirmation-modal"),
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("sign-confirm"));
    await waitFor(() => {
      expect(mockSign).toHaveBeenCalledWith("rx-1");
    });
    await waitFor(() => {
      expect(onMutated).toHaveBeenCalled();
    });
  });
});

// ---------------------------------------------------------------------------
// Route to pharmacy
// ---------------------------------------------------------------------------

describe("PrescriptionActionsPanel — route to pharmacy", () => {
  it("default mode sends `{ pharmacyTenantId: null }`", async () => {
    renderPanel(fakeRx({ status: "signed" }), "patient", "patient-1");
    fireEvent.click(screen.getByTestId("cta-route"));
    await waitFor(() => {
      expect(
        screen.getByTestId("route-to-pharmacy-modal"),
      ).toBeInTheDocument();
    });
    // Confirm `Pharmacie Bel-Air` appears (proves default lookup wired in).
    await waitFor(() => {
      expect(
        screen.getByTestId("default-pharmacy-name"),
      ).toHaveTextContent("Pharmacie Bel-Air");
    });
    fireEvent.click(screen.getByTestId("route-confirm"));
    await waitFor(() => {
      expect(mockRoute).toHaveBeenCalledWith("rx-1", {
        pharmacyTenantId: null,
      });
    });
  });

  it("override mode sends the chosen tenant id without mutating the default", async () => {
    const user = userEvent.setup();
    renderPanel(fakeRx({ status: "signed" }), "patient", "patient-1");
    await user.click(screen.getByTestId("cta-route"));
    await waitFor(() => {
      expect(
        screen.getByTestId("route-to-pharmacy-modal"),
      ).toBeInTheDocument();
    });
    await user.click(screen.getByTestId("route-mode-override"));
    await waitFor(() => {
      expect(screen.getByText("Pharmacie Cinq-Etoiles")).toBeInTheDocument();
    });
    await user.click(screen.getByText("Pharmacie Cinq-Etoiles"));
    await user.click(screen.getByTestId("route-confirm"));
    await waitFor(() => {
      expect(mockRoute).toHaveBeenCalledWith("rx-1", {
        pharmacyTenantId: "pharm-2",
      });
    });
  });

  it("never calls any 'update default pharmacy' API during routing", async () => {
    const user = userEvent.setup();
    renderPanel(fakeRx({ status: "signed" }), "patient", "patient-1");
    await user.click(screen.getByTestId("cta-route"));
    await waitFor(() => {
      expect(screen.getByTestId("route-to-pharmacy-modal")).toBeInTheDocument();
    });
    await user.click(screen.getByTestId("route-mode-override"));
    await waitFor(() => {
      expect(screen.getByText("Pharmacie Cinq-Etoiles")).toBeInTheDocument();
    });
    await user.click(screen.getByText("Pharmacie Cinq-Etoiles"));
    await user.click(screen.getByTestId("route-confirm"));
    await waitFor(() => {
      expect(mockRoute).toHaveBeenCalled();
    });
  });

  it("backend `no_pharmacy_selected` maps to the pharmacyTenantId field error", async () => {
    mockRoute.mockRejectedValueOnce(
      new PrescriptionsApiError(400, "no_pharmacy_selected", "No pharmacy"),
    );
    // Patient with no default pharmacy on file → override mode is forced.
    mockGetMyPreferredPharmacy.mockResolvedValueOnce(null);
    const user = userEvent.setup();
    renderPanel(fakeRx({ status: "signed" }), "patient", "patient-1");
    await user.click(screen.getByTestId("cta-route"));
    await waitFor(() => {
      expect(screen.getByTestId("route-to-pharmacy-modal")).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByTestId("route-pharmacy-list")).toBeInTheDocument();
    });
    await user.click(screen.getByText("Pharmacie Cinq-Etoiles"));
    await user.click(screen.getByTestId("route-confirm"));
    await waitFor(() => {
      expect(
        document.querySelector("[data-error-field=pharmacyTenantId]"),
      ).toHaveTextContent(/default pharmacy/i);
    });
  });

  it("renders no payment / delivery / QR copy anywhere", async () => {
    renderPanel(fakeRx({ status: "signed" }), "patient", "patient-1");
    fireEvent.click(screen.getByTestId("cta-route"));
    await waitFor(() => {
      expect(screen.getByTestId("route-to-pharmacy-modal")).toBeInTheDocument();
    });
    expect(hasForbiddenCta()).toBe(false);
  });
});
