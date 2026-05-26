/**
 * Printable paper-style prescription layout (stamp + signature from profile).
 */
import { format } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import type { ApiPrescription, ApiPrescriptionItem } from "@/services/prescriptionsApi";
import { formatDosageSummaryDisplay } from "@/lib/prescriptions/structuredDosage";

export interface PrescriptionPaperDocumentProps {
  prescription: ApiPrescription;
  items: ApiPrescriptionItem[];
  prescriberName: string;
  prescriberAddress: string | null;
  patientName: string;
  patientAddress: string | null;
  practiceLogoUrl: string | null;
  signatureUrl: string | null;
  prescriberIdentifier: string | null;
  prescriptionReference: string;
  qrValue: string | null;
  /** Root element id used by print CSS */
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

function formatAddressLine(parts: (string | null | undefined)[]): string | null {
  const line = parts.filter((p) => p && p.trim()).join(", ");
  return line.trim() || null;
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
  prescriberIdentifier,
  prescriptionReference,
  qrValue,
  printRootId = "prescription-paper-print",
}: PrescriptionPaperDocumentProps) {
  const issuedAt = prescription.signedAt ?? prescription.createdAt;

  return (
    <article
      id={printRootId}
      data-testid="prescription-paper-document"
      className="mx-auto max-w-[210mm] bg-white p-8 text-gray-900 shadow-sm print:shadow-none print:p-0"
    >
      <header className="border-b border-gray-300 pb-6">
        <div className="grid gap-5 sm:grid-cols-[1.3fr_1fr_132px]">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight">Prescription</h1>
            <p className="text-sm font-semibold">{prescriberName}</p>
            {prescriberAddress ? (
              <p className="text-xs text-gray-600 whitespace-pre-wrap">
                {prescriberAddress}
              </p>
            ) : null}
          </div>

          <div className="space-y-2 text-xs">
            <div className="rounded border border-gray-300 px-2 py-1">
              <p className="font-semibold text-gray-600">RPPS / Professional ID</p>
              <p className="font-mono text-sm">{prescriberIdentifier ?? "—"}</p>
            </div>
            <div className="rounded border border-gray-300 px-2 py-1">
              <p className="font-semibold text-gray-600">Prescription reference</p>
              <p className="font-mono text-sm">{prescriptionReference}</p>
            </div>
          </div>

          <div className="flex items-start justify-end">
            {qrValue ? (
              <div className="rounded border border-gray-300 bg-white p-1">
                <QRCodeSVG
                  value={qrValue}
                  size={116}
                  includeMargin={false}
                  data-testid="paper-qr-code"
                />
              </div>
            ) : (
              <div className="w-[116px] rounded border border-dashed border-gray-300 p-2 text-center text-[10px] text-gray-500">
                QR unavailable
              </div>
            )}
          </div>
        </div>
      </header>

      <section className="mt-6 grid gap-6 sm:grid-cols-2">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            Patient
          </h2>
          <p className="mt-1 font-medium">{patientName}</p>
          {patientAddress ? (
            <p className="mt-1 text-sm text-gray-700 whitespace-pre-wrap">
              {patientAddress}
            </p>
          ) : (
            <p className="mt-1 text-sm italic text-gray-500">Address not on file</p>
          )}
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            Prescriber
          </h2>
          <p className="mt-1 font-medium">{prescriberName}</p>
          <p className="mt-1 text-sm text-gray-700">Reference {prescriptionReference}</p>
          <p className="mt-2 text-sm text-gray-600">
            Issued {formatIssuedAt(issuedAt)}
          </p>
        </div>
      </section>

      {prescription.clinicalContext ? (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            Clinical context
          </h2>
          <p className="mt-1 text-sm whitespace-pre-wrap">
            {prescription.clinicalContext}
          </p>
        </section>
      ) : null}

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Medications
        </h2>
        <ul className="mt-3 space-y-4">
          {items.map((item, index) => (
            <li
              key={item.id}
              className="rounded-md border border-gray-200 p-4"
              data-testid={`paper-item-${index}`}
            >
              <p className="font-semibold">{item.medicationName}</p>
              {item.activeSubstance ? (
                <p className="text-sm text-gray-600">{item.activeSubstance}</p>
              ) : null}
              {item.strength ? (
                <p className="text-sm text-gray-600">{item.strength}</p>
              ) : null}
              <p className="mt-2 text-sm">
                <span className="font-medium text-gray-700">Posology: </span>
                {formatDosageSummaryDisplay(item)}
              </p>
              <p className="text-sm">
                <span className="font-medium text-gray-700">Quantity: </span>
                {item.prescribedQuantity} {item.unit ?? ""}
              </p>
              {item.instructions ? (
                <p className="mt-2 text-sm whitespace-pre-wrap">
                  <span className="font-medium text-gray-700">Instructions: </span>
                  {item.instructions}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-10 flex flex-wrap items-end justify-between gap-6 border-t border-gray-300 pt-6">
        <div className="text-sm text-gray-600">
          <p>
            Status: <span className="font-medium capitalize">{prescription.status.replace(/_/g, " ")}</span>
          </p>
          {qrValue ? (
            <p className="mt-1 text-xs">
              QR verifies this prescription fingerprint.
            </p>
          ) : null}
          <p className="mt-1">
            This document reflects the signed clinical prescription in Mediloop.
          </p>
        </div>
        <div className="flex flex-wrap items-end justify-end gap-8">
          {practiceLogoUrl ? (
            <div className="text-right">
              <p className="mb-1 text-xs font-medium text-gray-500">Practice stamp</p>
              <img
                src={practiceLogoUrl}
                alt=""
                className="max-h-20 max-w-[160px] object-contain"
              />
            </div>
          ) : null}
          {signatureUrl ? (
            <div className="text-right">
              <p className="mb-1 text-xs font-medium text-gray-500">Signature</p>
              <img
                src={signatureUrl}
                alt=""
                className="max-h-16 max-w-[200px] object-contain"
                data-testid="paper-signature"
              />
            </div>
          ) : (
            <p className="text-sm italic text-amber-700" data-testid="paper-signature-missing">
              Signature not uploaded — add it in Professional settings.
            </p>
          )}
        </div>
      </footer>
    </article>
  );
}

/** Build a single-line prescriber address from profile fields. */
export function formatPrescriberAddressFromProfile(profile: {
  address?: string | null;
  city?: string | null;
}): string | null {
  return formatAddressLine([profile.address, profile.city]);
}
