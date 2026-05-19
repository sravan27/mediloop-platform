/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SecuredPrescriptionPharmacyPanel } from "./SecuredPrescriptionPharmacyPanel";

const listMock = vi.fn();
const verifyMock = vi.fn();

vi.mock("@/services/prescriptionsApi", () => ({
  listSecuredArtifacts: (...args: unknown[]) => listMock(...args),
  verifySecuredPrescriptionAuthenticated: (...args: unknown[]) =>
    verifyMock(...args),
}));

function renderPanel() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SecuredPrescriptionPharmacyPanel
        prescriptionId="11111111-1111-4111-8111-111111111111"
        prescriptionSecurityLevel="mediloop_secured"
      />
    </QueryClientProvider>,
  );
}

describe("SecuredPrescriptionPharmacyPanel", () => {
  beforeEach(() => {
    listMock.mockReset();
    verifyMock.mockReset();
    listMock.mockResolvedValue({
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
  });

  it("shows verify action when artifacts exist", async () => {
    renderPanel();
    expect(
      await screen.findByTestId("pharmacy-verify-secured-prescription"),
    ).toBeTruthy();
    expect(screen.getByText(/delivery QR/i)).toBeTruthy();
    expect(screen.getByText(/official CPAM/i)).toBeTruthy();
  });

  it("shows richer verify result without PHI", async () => {
    verifyMock.mockResolvedValue({
      result: "valid",
      prescriptionId: "11111111-1111-4111-8111-111111111111",
      artifactId: "art-1",
      artifactStatus: "valid",
      jurisdiction: "FR",
      createdAt: "2026-05-13T00:00:00.000Z",
      expiresAt: "2027-01-01T00:00:00.000Z",
      payloadHashPrefix: "abcd1234",
      lineItemCount: 2,
      prescriptionStatus: "signed",
      officialSubmissionStatus: "unavailable",
      hasSignedPdfArtifact: false,
      signedPdfPlaceholderNote: "Signed PDF not generated yet.",
    });
    const user = userEvent.setup();
    renderPanel();
    await screen.findByTestId("pharmacy-verify-secured-prescription");
    await user.click(screen.getByTestId("pharmacy-verify-secured-prescription"));
    const result = await screen.findByTestId("pharmacy-secured-verify-result");
    expect(result.textContent).toMatch(/Valid/);
    expect(result.textContent).not.toMatch(/Amoxicillin/);
  });
});
