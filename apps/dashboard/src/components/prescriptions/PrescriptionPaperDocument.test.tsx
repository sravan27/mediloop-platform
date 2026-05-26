/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { PrescriptionPaperDocument } from "./PrescriptionPaperDocument";
import type {
  ApiPrescription,
  ApiPrescriptionItem,
  PrescriptionDocumentVerificationMetadata,
} from "@/services/prescriptionsApi";

vi.mock("jsbarcode", () => ({
  default: vi.fn(),
}));

vi.mock("qrcode.react", () => ({
  QRCodeSVG: ({ "data-testid": testId }: { "data-testid"?: string }) => (
    <div data-testid={testId ?? "paper-qr-code"} />
  ),
}));

const rx: ApiPrescription = {
  id: "31ccc583-6875-41d3-8d3b-89ef8d01174b",
  countryCode: "LU",
  patientId: "p1",
  animalId: null,
  prescriberUserId: "d1",
  professionalTenantId: "t1",
  createdByMembershipId: "m1",
  prescriberType: "doctor",
  prescriptionType: "normal",
  recurrenceType: "one_off",
  status: "signed",
  secureControlStatus: "not_secure",
  officialSystemStatus: "not_submitted",
  prescriptionSecurityLevel: "internal",
  jurisdiction: "LU",
  officialSubmissionStatus: "not_applicable",
  clinicalContext: null,
  officialPrescriptionId: null,
  officialPrescriptionQrPayloadRef: null,
  signedDocumentFileId: null,
  expiresAt: null,
  signedAt: "2026-05-19T10:00:00.000Z",
  cancelledAt: null,
  cancellationReason: null,
  createdAt: "2026-05-19T09:00:00.000Z",
  updatedAt: "2026-05-19T10:00:00.000Z",
  patientDisplayName: "Jane Patient",
  prescriberDisplayName: "Dr Smith",
};

const item: ApiPrescriptionItem = {
  id: "item-1",
  prescriptionId: rx.id,
  medicationCode: "3400930000000",
  medicationCodeSystem: "CIP13",
  medicationName: "Doliprane 1000 mg",
  activeSubstance: "paracetamol",
  dosageForm: "tablet",
  strength: "1000 mg",
  prescribedQuantity: 16,
  unit: "tablet",
  boxSize: null,
  doseAmount: 1,
  doseUnit: "tablet",
  frequencyPerDay: 3,
  durationDays: 5,
  route: "oral",
  substitutionAllowed: true,
  genericGroupCode: null,
  isControlledOrSecured: false,
  instructions: "Take with water",
  structuredDosage: null,
  createdAt: "2026-05-19T09:00:00.000Z",
};

const verification: PrescriptionDocumentVerificationMetadata = {
  prescriptionReference: "RX-31CCC583",
  verificationReference: "abc123verificationreference0000",
  verificationPath: "/api/prescriptions/document-verify/abc",
  qrPayloadVersion: "1",
  barcodePayloadVersion: "1",
  signingProvider: "mediloop_internal",
  signingLevel: "visual_signature",
  doctorProfessionalId: "LU-998877",
  doctorProfessionalIdType: "LU_PROFESSIONAL_ID",
  jurisdictionCountry: "LU",
  signedAt: "2026-05-19T10:00:00.000Z",
  signatureAssetKey: "sig/key",
  signatureAssetVersion: "2026-05-19T08:00:00.000Z",
  stampAssetKey: "logo/key",
  barcodesEnabled: true,
  prescriptionBarcodePayload: "RX-31CCC583",
  professionalIdBarcodePayload: "LU-998877",
  revocationStatus: "none",
};

describe("PrescriptionPaperDocument", () => {
  it("renders QR, signature block, and no top stamp duplicate", () => {
    render(
      <PrescriptionPaperDocument
        prescription={rx}
        items={[item]}
        prescriberName="Dr Smith"
        prescriberAddress="Luxembourg"
        patientName="Jane Patient"
        patientAddress={null}
        practiceLogoUrl="https://example.com/logo.png"
        signatureUrl="https://example.com/sig.png"
        verification={verification}
        qrPayload="http://localhost:8000/api/prescriptions/document-verify/abc"
        verificationUrl="http://localhost:8000/api/prescriptions/document-verify/abc"
        showBarcodes
      />,
    );

    expect(screen.getByTestId("paper-qr-code")).toBeTruthy();
    expect(screen.getByTestId("paper-signature-block")).toBeTruthy();
    expect(screen.getByTestId("paper-signature")).toBeTruthy();
    expect(screen.getByTestId("paper-practice-stamp")).toBeTruthy();
    expect(screen.getAllByText(/Signé électroniquement/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/^Ordonnance$/i)).toBeTruthy();
    expect(screen.getByTestId("paper-barcode-prescription")).toBeTruthy();
  });

  it("hides barcodes when disabled", () => {
    render(
      <PrescriptionPaperDocument
        prescription={rx}
        items={[item]}
        prescriberName="Dr Smith"
        prescriberAddress={null}
        patientName="Jane Patient"
        patientAddress={null}
        practiceLogoUrl={null}
        signatureUrl={null}
        verification={{ ...verification, barcodesEnabled: false }}
        qrPayload="http://localhost:8000/api/prescriptions/document-verify/abc"
        verificationUrl="http://localhost:8000/api/prescriptions/document-verify/abc"
        showBarcodes={false}
      />,
    );

    expect(screen.queryByTestId("paper-barcode-prescription")).toBeNull();
    expect(screen.getByTestId("paper-signature-missing")).toBeTruthy();
  });
});
