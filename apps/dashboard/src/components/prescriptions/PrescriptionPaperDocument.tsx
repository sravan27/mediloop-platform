/**
 * Printable Luxembourg-style prescription layout with verification codes.
 */
import { format } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import type { ApiPrescription, ApiPrescriptionItem } from "@/services/prescriptionsApi";
import type { PrescriptionDocumentVerificationMetadata } from "@/services/prescriptionsApi";
import { formatDosageSummaryDisplay } from "@/lib/prescriptions/structuredDosage";
import { professionalIdLabel } from "@/lib/prescriptions/prescriptionDocumentVerification";
import { PrescriptionCode128Barcode } from "./PrescriptionCode128Barcode";

export interface PrescriptionPaperDocumentProps {
  prescription: ApiPrescription;
  items: ApiPrescriptionItem[];
  prescriberName: string;
  prescriberAddress: string | null;
  patientName: string;
  patientAddress: string | null;
  practiceLogoUrl: string | null;
  signatureUrl: string | null;
  verification: PrescriptionDocumentVerificationMetadata;
  qrPayload: string;
  verificationUrl: string;
  showBarcodes: boolean;
  printRootId?: string;
}

function formatIssuedAt(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PPpp");
  } catch {
    return iso;
  }
}

function formatIssuedDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP");
  } catch {
    return iso;
  }
}

export function PrescriptionPaperDocument({
  prescription,
  items,
  prescriberName,
  prescriberAddress,
  patientName,
  patientAddress,
  practiceLogoUrl,
  signatureUrl,
  verification,
  qrPayload,
  verificationUrl,
  showBarcodes,
  printRootId = "prescription-paper-print",
}: PrescriptionPaperDocumentProps) {
  const issuedAt = verification.signedAt;
  const idLabel = professionalIdLabel(verification.doctorProfessionalIdType);

  return (
    <article
      id={printRootId}
      data-testid="prescription-paper-document"
      className="mx-auto max-w-[210mm] bg-white p-8 text-gray-900 shadow-sm print:shadow-none print:p-0"
    >
      <header className="border-b border-gray-300 pb-5">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Ordonnance</h1>
            <p className="mt-1 text-sm font-semibold">{prescriberName}</p>
            {prescriberAddress ? (
              <p className="text-xs text-gray-600 whitespace-pre-wrap">
                {prescriberAddress}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-start justify-end gap-3">
            {showBarcodes && verification.prescriptionBarcodePayload ? (
              <PrescriptionCode128Barcode
                value={verification.prescriptionBarcodePayload}
                label="Prescription ref."
                testId="paper-barcode-prescription"
              />
            ) : null}
            {showBarcodes && verification.professionalIdBarcodePayload ? (
              <PrescriptionCode128Barcode
                value={verification.professionalIdBarcodePayload}
                label={idLabel}
                testId="paper-barcode-professional-id"
              />
            ) : null}
            <div className="rounded border border-gray-300 bg-white p-1">
              <QRCodeSVG
                value={qrPayload}
                size={108}
                data-testid="paper-qr-code"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded border border-gray-200 px-2 py-1">
            <span className="font-semibold text-gray-600">{idLabel}: </span>
            <span className="font-mono">
              {verification.doctorProfessionalId ?? "—"}
            </span>
          </div>
          <div className="rounded border border-gray-200 px-2 py-1">
            <span className="font-semibold text-gray-600">Reference: </span>
            <span className="font-mono">{verification.prescriptionReference}</span>
          </div>
        </div>
      </header>

      <section className="mt-5 flex flex-wrap justify-between gap-4 text-sm">
        <div>
          <p className="text-xs font-semibold uppercase text-gray-500">Patient</p>
          <p className="font-medium">{patientName}</p>
          {patientAddress ? (
            <p className="text-gray-700 whitespace-pre-wrap">{patientAddress}</p>
          ) : (
            <p className="italic text-gray-500">Address not on file</p>
          )}
        </div>
        <div className="text-right">
          <p>Le {formatIssuedDate(issuedAt)}</p>
          <p className="text-xs text-gray-600 mt-1">
            Verify: {verification.verificationReference}
          </p>
        </div>
      </section>

      {prescription.clinicalContext ? (
        <section className="mt-5 text-sm">
          <p className="text-xs font-semibold uppercase text-gray-500">
            Clinical context
          </p>
          <p className="whitespace-pre-wrap">{prescription.clinicalContext}</p>
        </section>
      ) : null}

      <section className="mt-8">
        <ul className="space-y-3">
          {items.map((item, index) => (
            <li
              key={item.id}
              className="text-sm"
              data-testid={`paper-item-${index}`}
            >
              <p className="font-bold uppercase tracking-tight">
                {item.medicationName}
              </p>
              {item.strength ? (
                <p className="text-gray-700">{item.strength}</p>
              ) : null}
              <p className="text-gray-800">{formatDosageSummaryDisplay(item)}</p>
              {item.instructions ? (
                <p className="text-gray-700 whitespace-pre-wrap">
                  {item.instructions}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-10 border-t border-gray-300 pt-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="text-xs text-gray-600 max-w-sm">
            <p>
              Signé électroniquement le {formatIssuedAt(issuedAt)} par{" "}
              <span className="font-medium">{prescriberName}</span>
            </p>
            <p className="mt-1 break-all">{verificationUrl}</p>
            <p className="mt-1">
              Mediloop — {verification.signingProvider} /{" "}
              {verification.signingLevel.replace(/_/g, " ")}
            </p>
          </div>

          <div
            className="rounded-md border border-blue-200 bg-blue-50/40 px-4 py-3"
            data-testid="paper-signature-block"
          >
            <p className="text-[10px] text-blue-800">
              Signé électroniquement le {formatIssuedDate(issuedAt)}
            </p>
            <p className="font-semibold text-sm">{prescriberName}</p>
            <div className="mt-2 flex flex-wrap items-end justify-end gap-4">
              {practiceLogoUrl ? (
                <img
                  src={practiceLogoUrl}
                  alt=""
                  className="max-h-16 max-w-[140px] object-contain"
                  data-testid="paper-practice-stamp"
                />
              ) : null}
              {signatureUrl ? (
                <img
                  src={signatureUrl}
                  alt=""
                  className="max-h-14 max-w-[180px] object-contain"
                  data-testid="paper-signature"
                />
              ) : (
                <p
                  className="text-xs italic text-amber-700"
                  data-testid="paper-signature-missing"
                >
                  Signature not configured
                </p>
              )}
            </div>
          </div>
        </div>
      </footer>
    </article>
  );
}

export function formatPrescriberAddressFromProfile(profile: {
  address?: string | null;
  city?: string | null;
}): string | null {
  const parts = [profile.address, profile.city].filter((p) => p && p.trim());
  const line = parts.join(", ");
  return line.trim() || null;
}
