/**
 * Printable summary for doctor-attested patient upload artifacts.
 */
import { format } from "date-fns";
import { QRCodeSVG } from "qrcode.react";

import {
  attestedUploadContentSourceDisclaimer,
  attestedUploadProfessionalIdLabel,
  attestedUploadSigningLevelLabel,
} from "@/lib/prescriptions/attestedUploadArtifact";
import { prescriptionBarcodesEnabled } from "@/lib/prescriptions/prescriptionDocumentVerification";
import type { AttestedUploadSnapshotV1 } from "@/services/prescriptionDocumentsApi";
import { PrescriptionCode128Barcode } from "./PrescriptionCode128Barcode";

export interface AttestedUploadArtifactSummaryDocumentProps {
  snapshot: AttestedUploadSnapshotV1;
  contentSource: string;
  verificationUrl: string;
  qrPayload: string;
  printRootId?: string;
}

function formatWhen(iso: string): string {
  try {
    return format(new Date(iso), "PPpp");
  } catch {
    return iso;
  }
}

export function AttestedUploadArtifactSummaryDocument({
  snapshot,
  contentSource,
  verificationUrl,
  qrPayload,
  printRootId = "attested-upload-print",
}: AttestedUploadArtifactSummaryDocumentProps) {
  const verification = snapshot.documentVerification;
  const idLabel = attestedUploadProfessionalIdLabel(
    snapshot.prescriber.professionalIdType,
  );
  const showBarcodes = prescriptionBarcodesEnabled();
  const disclaimer = attestedUploadContentSourceDisclaimer(contentSource);

  return (
    <article
      id={printRootId}
      data-testid="attested-upload-summary-document"
      className="mx-auto max-w-[210mm] bg-white p-8 text-gray-900 shadow-sm print:shadow-none print:p-0"
    >
      <header className="border-b border-gray-300 pb-5">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              Attested prescription summary
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Patient paper upload — doctor confirmed issuance
            </p>
            <p className="mt-2 text-sm font-semibold">
              {snapshot.prescriber.displayName ?? snapshot.prescriber.email}
            </p>
            <p className="text-xs text-gray-600">{snapshot.prescriber.email}</p>
          </div>
          <div className="flex flex-wrap items-start justify-end gap-3">
            {showBarcodes && verification.prescriptionBarcodePayload ? (
              <PrescriptionCode128Barcode
                value={verification.prescriptionBarcodePayload}
                label="Upload ref."
                testId="attested-barcode-upload"
              />
            ) : null}
            {showBarcodes && verification.professionalIdBarcodePayload ? (
              <PrescriptionCode128Barcode
                value={verification.professionalIdBarcodePayload}
                label={idLabel}
                testId="attested-barcode-professional-id"
              />
            ) : null}
            <div className="rounded border border-gray-300 bg-white p-1">
              <QRCodeSVG
                value={qrPayload}
                size={108}
                data-testid="attested-upload-qr-code"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded border border-gray-200 px-2 py-1">
            <span className="font-semibold text-gray-600">Upload ref.: </span>
            <span className="font-mono">{verification.uploadReference}</span>
          </div>
          {snapshot.prescriber.professionalId ? (
            <div className="rounded border border-gray-200 px-2 py-1">
              <span className="font-semibold text-gray-600">{idLabel}: </span>
              <span className="font-mono">{snapshot.prescriber.professionalId}</span>
            </div>
          ) : null}
        </div>
      </header>

      <section className="mt-5 space-y-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-gray-500">Patient</p>
            <p>{snapshot.patient.displayName ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-gray-500">Attested</p>
            <p>{formatWhen(snapshot.attestedAt)}</p>
          </div>
        </div>

        {disclaimer ? (
          <p className="rounded-md border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
            {disclaimer}
          </p>
        ) : null}

        {snapshot.clinical && snapshot.clinical.items.length > 0 ? (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-gray-500">
              Medications (from linked e-prescription)
            </p>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-300">
                  <th className="py-2 pr-2 font-semibold">Medication</th>
                  <th className="py-2 pr-2 font-semibold">Dosage</th>
                  <th className="py-2 font-semibold">Qty</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.clinical.items.map((item, index) => (
                  <tr key={index} className="border-b border-gray-100">
                    <td className="py-2 pr-2 align-top">{item.medicationDisplay}</td>
                    <td className="py-2 pr-2 align-top text-gray-700">
                      {item.dosageSummary ?? "—"}
                    </td>
                    <td className="py-2 align-top text-gray-700">
                      {item.quantity ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        <div className="rounded-md border border-blue-200 bg-blue-50/40 px-4 py-3 text-xs text-blue-900">
          <p>
            {attestedUploadSigningLevelLabel(snapshot.trust.signingLevel)} via{" "}
            {snapshot.trust.provider}
          </p>
          {snapshot.trust.providerVerificationId ? (
            <p className="mt-1 font-mono">
              Verification: {snapshot.trust.providerVerificationId}
            </p>
          ) : null}
          <p className="mt-2 break-all text-blue-800">{verificationUrl}</p>
        </div>
      </section>
    </article>
  );
}
