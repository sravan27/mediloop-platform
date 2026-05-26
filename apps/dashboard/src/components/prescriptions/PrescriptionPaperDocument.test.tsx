/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PrescriptionPaperDocument } from "./PrescriptionPaperDocument";
import type { ApiPrescription, ApiPrescriptionItem } from "@/services/prescriptionsApi";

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
  clinicalContext: "Sore throat",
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

describe("PrescriptionPaperDocument", () => {
  it("renders patient, medication, and signature image", () => {
    render(
      <PrescriptionPaperDocument
        prescription={rx}
        items={[item]}
        prescriberName="Dr Smith"
        prescriberAddress="12 Rue Example, Luxembourg"
        patientName="Jane Patient"
        patientAddress={null}
        practiceLogoUrl="https://example.com/logo.png"
        signatureUrl="https://example.com/sig.png"
        prescriberIdentifier="LU-123456"
        prescriptionReference="RX-2026-0001"
        qrValue="mediloop:prescription:31ccc583-6875-41d3-8d3b-89ef8d01174b"
      />,
    );

    expect(screen.getByText("Jane Patient")).toBeTruthy();
    expect(screen.getByText("Doliprane 1000 mg")).toBeTruthy();
    expect(screen.getAllByText(/Take with water/).length).toBeGreaterThan(0);
    expect(screen.getByTestId("paper-signature")).toBeTruthy();
    expect(screen.getByTestId("paper-qr-code")).toBeTruthy();
  });

  it("shows hint when signature is missing", () => {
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
        prescriberIdentifier={null}
        prescriptionReference="RX-2026-0001"
        qrValue={null}
      />,
    );

    expect(screen.getByTestId("paper-signature-missing")).toBeTruthy();
  });
});
