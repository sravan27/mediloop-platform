/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SecuredPrescriptionSection } from "./SecuredPrescriptionSection";
import type { ApiPrescription } from "@/services/prescriptionsApi";

const secureMock = vi.fn();
const listArtifactsMock = vi.fn();

vi.mock("@/services/prescriptionsApi", () => ({
  securePrescription: (...args: unknown[]) => secureMock(...args),
  listSecuredArtifacts: (...args: unknown[]) => listArtifactsMock(...args),
}));

function signedRx(
  overrides: Partial<ApiPrescription> = {},
): ApiPrescription {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    countryCode: "FR",
    patientId: "p1",
    animalId: null,
    prescriberUserId: "doc-1",
    professionalTenantId: "t1",
    createdByMembershipId: "m1",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "signed",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
    clinicalContext: null,
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: "2026-05-13T00:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

function renderSection(rx: ApiPrescription, role = "doctor", userId = "doc-1") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SecuredPrescriptionSection
        prescription={rx}
        role={role}
        userId={userId}
        onPrescriptionUpdated={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

describe("SecuredPrescriptionSection", () => {
  beforeEach(() => {
    secureMock.mockReset();
    listArtifactsMock.mockResolvedValue({ artifacts: [] });
  });

  it("shows secure action when signed", () => {
    renderSection(signedRx());
    expect(
      screen.getByTestId("cta-create-secured-prescription"),
    ).toBeTruthy();
  });

  it("hides secure action when not signed", () => {
    renderSection(signedRx({ status: "draft" }));
    expect(screen.queryByTestId("cta-create-secured-prescription")).toBeNull();
  });

  it("confirmation copy says not official national submission", async () => {
    const user = userEvent.setup();
    renderSection(signedRx());
    await user.click(screen.getByTestId("cta-create-secured-prescription"));
    expect(screen.getByTestId("secured-prescription-confirm-modal")).toBeTruthy();
    expect(screen.getByText(/official CPAM, CNAM, CNS, or DSP/i)).toBeTruthy();
  });

  it("renders secured badge and re-secure CTA when already secured", async () => {
    listArtifactsMock.mockResolvedValue({
      artifacts: [{
        id: "art-1",
        artifactType: "canonical_payload",
        status: "valid",
        createdAt: "2026-05-13T00:00:00.000Z",
        expiresAt: "2027-01-01T00:00:00.000Z",
        revokedAt: null,
        supersededByArtifactId: null,
        hasSignedPdf: false,
      }],
    });
    renderSection(
      signedRx({ prescriptionSecurityLevel: "mediloop_secured" }),
    );
    expect(screen.getByTestId("secured-prescription-badge")).toBeTruthy();
    expect(screen.getByTestId("cta-create-secured-prescription")).toBeTruthy();
    expect(
      (await screen.findByTestId("secured-artifact-status-value")).textContent,
    ).toBe("Valid");
  });

  it("shows revoked status from artifacts", async () => {
    listArtifactsMock.mockResolvedValue({
      artifacts: [{
        id: "art-1",
        artifactType: "canonical_payload",
        status: "revoked",
        createdAt: "2026-05-13T00:00:00.000Z",
        expiresAt: "2027-01-01T00:00:00.000Z",
        revokedAt: "2026-05-14T00:00:00.000Z",
        supersededByArtifactId: null,
        hasSignedPdf: false,
      }],
    });
    renderSection(
      signedRx({ prescriptionSecurityLevel: "mediloop_secured" }),
    );
    expect(
      await screen.findByTestId("secured-artifact-status-value"),
    ).toHaveTextContent("Revoked");
  });

  it("shows official status disabled copy for FR", () => {
    renderSection(signedRx({ jurisdiction: "FR", officialSubmissionStatus: "unavailable" }));
    expect(screen.getByTestId("official-submission-status-copy").textContent).toMatch(
      /not enabled yet/i,
    );
  });

  it("patient cannot create secured artifact", () => {
    renderSection(signedRx(), "patient", "p1");
    expect(screen.queryByTestId("cta-create-secured-prescription")).toBeNull();
  });
});
