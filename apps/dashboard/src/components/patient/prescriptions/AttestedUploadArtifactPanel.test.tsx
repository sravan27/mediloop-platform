/* @vitest-environment jsdom */
import * as React from "react";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { AttestedUploadArtifactPanel } from "./AttestedUploadArtifactPanel";

vi.mock("@/services/prescriptionDocumentsApi", () => ({
  getAttestedUploadArtifact: vi.fn(),
  PrescriptionDocumentsApiError: class PrescriptionDocumentsApiError extends Error {
    constructor(
      message: string,
      readonly status: number,
      readonly code?: string,
    ) {
      super(message);
    }
  },
}));

import {
  getAttestedUploadArtifact,
  PrescriptionDocumentsApiError,
} from "@/services/prescriptionDocumentsApi";

const DOCUMENT_ID = "99999999-9999-4999-8999-999999999999";

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("AttestedUploadArtifactPanel", () => {
  it("renders nothing when trust status is not attested", () => {
    const { container } = renderWithClient(
      <AttestedUploadArtifactPanel
        documentId={DOCUMENT_ID}
        trustStatus="PATIENT_UPLOADED"
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows pending message when artifact is not ready", async () => {
    vi.mocked(getAttestedUploadArtifact).mockRejectedValue(
      new PrescriptionDocumentsApiError(
        "No active attested digital artifact exists for this upload.",
        404,
        "attested_artifact_not_found",
      ),
    );

    renderWithClient(
      <AttestedUploadArtifactPanel
        documentId={DOCUMENT_ID}
        trustStatus="DOCTOR_ATTESTED"
      />,
    );

    expect(
      await screen.findByTestId("attested-artifact-pending"),
    ).toBeTruthy();
  });

  it("shows preview when artifact loads", async () => {
    vi.mocked(getAttestedUploadArtifact).mockResolvedValue({
      artifact: {
        id: "artifact-1",
        prescriptionDocumentId: DOCUMENT_ID,
        attestationId: "att-1",
        contentSource: "attestation_metadata_only",
        status: "active",
        snapshotHash: "hash",
        verificationReference: "ref",
        verificationPath: "/api/prescriptions/upload-document-verify/ref",
        snapshot: {
          schemaVersion: 1,
          documentId: DOCUMENT_ID,
          attestationId: "att-1",
          attestedAt: "2026-06-01T12:00:00.000Z",
          patient: { displayName: "Patient" },
          prescriber: {
            displayName: "Dr Test",
            email: "dr@test.com",
            professionalId: null,
            professionalIdType: null,
          },
          trust: {
            provider: "email_link",
            signingLevel: "email_confirmation",
            providerVerificationId: null,
            providerSignedAt: null,
          },
          originalDocument: { sha256: "sha", mimeType: "application/pdf" },
          documentVerification: {
            uploadReference: "UP-99999999",
            verificationReference: "ref",
            verificationPath: "/api/prescriptions/upload-document-verify/ref",
            qrPayloadVersion: 1,
            barcodePayloadVersion: 1,
            prescriptionBarcodePayload: "UP-99999999",
            professionalIdBarcodePayload: null,
          },
        },
        createdAt: "2026-06-01T12:00:00.000Z",
      },
      verificationUrl: "https://api.example.com/api/prescriptions/upload-document-verify/ref",
      qrPayload: "https://api.example.com/api/prescriptions/upload-document-verify/ref",
      pdfDownloadUrl: null,
    });

    renderWithClient(
      <AttestedUploadArtifactPanel
        documentId={DOCUMENT_ID}
        trustStatus="DOCTOR_ATTESTED"
      />,
    );

    expect(
      await screen.findByTestId("attested-artifact-toggle-preview"),
    ).toBeTruthy();
  });

  it("shows download PDF when server URL is available", async () => {
    vi.mocked(getAttestedUploadArtifact).mockResolvedValue({
      artifact: {
        id: "artifact-1",
        prescriptionDocumentId: DOCUMENT_ID,
        attestationId: "att-1",
        contentSource: "attestation_metadata_only",
        status: "active",
        snapshotHash: "hash",
        verificationReference: "ref",
        verificationPath: "/api/prescriptions/upload-document-verify/ref",
        snapshot: {
          schemaVersion: 1,
          documentId: DOCUMENT_ID,
          attestationId: "att-1",
          attestedAt: "2026-06-01T12:00:00.000Z",
          patient: { displayName: "Patient" },
          prescriber: {
            displayName: "Dr Test",
            email: "dr@test.com",
            professionalId: null,
            professionalIdType: null,
          },
          trust: {
            provider: "email_link",
            signingLevel: "email_confirmation",
            providerVerificationId: null,
            providerSignedAt: null,
          },
          originalDocument: { sha256: "sha", mimeType: "application/pdf" },
          documentVerification: {
            uploadReference: "UP-99999999",
            verificationReference: "ref",
            verificationPath: "/api/prescriptions/upload-document-verify/ref",
            qrPayloadVersion: 1,
            barcodePayloadVersion: 1,
            prescriptionBarcodePayload: "UP-99999999",
            professionalIdBarcodePayload: null,
          },
        },
        createdAt: "2026-06-01T12:00:00.000Z",
      },
      verificationUrl: "https://api.example.com/api/prescriptions/upload-document-verify/ref",
      qrPayload: "https://api.example.com/api/prescriptions/upload-document-verify/ref",
      pdfDownloadUrl: "https://r2.example.com/attested.pdf",
    });

    renderWithClient(
      <AttestedUploadArtifactPanel
        documentId={DOCUMENT_ID}
        trustStatus="DOCTOR_ATTESTED"
      />,
    );

    const link = await screen.findByTestId("attested-artifact-download-pdf");
    expect(link.getAttribute("href")).toBe("https://r2.example.com/attested.pdf");
  });
});
