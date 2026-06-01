import * as React from "react";
import { format } from "date-fns";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { PrescriptionTrustStatus } from "@/services/prescriptionDocumentsApi";

const TRUST_STEPS: {
  key: PrescriptionTrustStatus | "OCR";
  label: string;
  description: string;
}[] = [
  {
    key: "PATIENT_UPLOADED",
    label: "Patient upload",
    description: "The original file was received by Mediloop.",
  },
  {
    key: "OCR",
    label: "Document analysis",
    description: "Prescriber hints extracted when readable on the scan.",
  },
  {
    key: "INTEGRITY_PROTECTED",
    label: "Integrity protected",
    description: "A secure fingerprint was recorded to detect tampering.",
  },
  {
    key: "DOCTOR_ATTESTATION_REQUESTED",
    label: "Doctor attestation requested",
    description: "Secure email sent to the external prescriber when available.",
  },
  {
    key: "DOCTOR_ATTESTED",
    label: "Doctor attested",
    description: "The prescriber confirmed they issued this prescription.",
  },
  {
    key: "PHARMACY_VERIFIED",
    label: "Pharmacy review",
    description: "The pharmacy reviewed the document in their professional workflow.",
  },
];

function stepReached(
  current: PrescriptionTrustStatus,
  step: (typeof TRUST_STEPS)[number]["key"],
  ocrStatus: string,
): boolean {
  const order: PrescriptionTrustStatus[] = [
    "PATIENT_UPLOADED",
    "OCR_PROCESSED",
    "INTEGRITY_PROTECTED",
    "DOCTOR_ATTESTATION_REQUESTED",
    "DOCTOR_ATTESTED",
    "PHARMACY_VERIFIED",
  ];
  if (step === "OCR") {
    return ocrStatus === "COMPLETED" || order.indexOf(current) >= order.indexOf("OCR_PROCESSED");
  }
  if (current === "REJECTED" || current === "EXPIRED") {
    return step === "PATIENT_UPLOADED";
  }
  const currentIdx = order.indexOf(current);
  const stepIdx = order.indexOf(step as PrescriptionTrustStatus);
  return currentIdx >= stepIdx && stepIdx >= 0;
}

function ocrStepDescription(
  ocrStatus: string,
  ocrHasPrescriberHints?: boolean,
  ocrNeedsEmailVerification?: boolean,
): string {
  if (ocrStatus === "PENDING" || ocrStatus === "PROCESSING") {
    return "Reading printed text and handwriting when available.";
  }
  if (ocrStatus === "FAILED") {
    return "Automatic reading could not finish. You can continue manually.";
  }
  if (ocrStatus === "SKIPPED") {
    return "Automatic reading was not run for this upload.";
  }
  if (ocrStatus === "COMPLETED" && ocrNeedsEmailVerification) {
    return "We found a possible prescriber email — please verify it before attestation.";
  }
  if (ocrStatus === "COMPLETED" && ocrHasPrescriberHints === false) {
    return "Analysis finished, but no prescriber email was found. Consider retaking the photo in good light.";
  }
  return (
    TRUST_STEPS.find((step) => step.key === "OCR")?.description ??
    "Prescriber hints extracted when readable on the scan."
  );
}

export function PrescriptionTrustTimeline({
  trustStatus,
  ocrStatus,
  ocrHasPrescriberHints,
  ocrNeedsEmailVerification,
}: {
  trustStatus: PrescriptionTrustStatus;
  ocrStatus: string;
  ocrHasPrescriberHints?: boolean;
  ocrNeedsEmailVerification?: boolean;
}) {
  return (
    <ol
      className="list-none space-y-4 text-left"
      data-testid="prescription-trust-timeline"
    >
      {TRUST_STEPS.map((step) => {
        const done = stepReached(trustStatus, step.key, ocrStatus);
        const inProgress =
          !done &&
          ((step.key === "OCR" &&
            (ocrStatus === "PROCESSING" || ocrStatus === "PENDING")) ||
            (step.key === trustStatus));
        const Icon = done ? CheckCircle2 : inProgress ? Loader2 : Circle;
        const description =
          step.key === "OCR"
            ? ocrStepDescription(
                ocrStatus,
                ocrHasPrescriberHints,
                ocrNeedsEmailVerification,
              )
            : step.description;
        return (
          <li key={step.key} className="flex items-start gap-3 text-left">
            <Icon
              className={
                "mt-0.5 h-5 w-5 shrink-0 " +
                (done
                  ? "text-emerald-600"
                  : inProgress
                  ? "animate-spin text-primary"
                  : "text-muted-foreground")
              }
            />
            <div className="min-w-0 flex-1 text-left">
              <p className="text-sm font-medium">{step.label}</p>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function PrescriptionTrustStatusBadge({
  status,
}: {
  status: PrescriptionTrustStatus;
}) {
  const labels: Record<PrescriptionTrustStatus, string> = {
    PATIENT_UPLOADED: "Patient uploaded",
    OCR_PROCESSED: "OCR processed",
    INTEGRITY_PROTECTED: "Integrity protected",
    DOCTOR_ATTESTATION_REQUESTED: "Attestation requested",
    DOCTOR_ATTESTED: "Doctor attested",
    PHARMACY_VERIFIED: "Pharmacy reviewed",
    REJECTED: "Rejected",
    EXPIRED: "Expired",
  };
  const variant =
    status === "REJECTED" || status === "EXPIRED"
      ? "destructive"
      : status === "DOCTOR_ATTESTED" || status === "PHARMACY_VERIFIED"
      ? "success"
      : "secondary";
  return <Badge variant={variant}>{labels[status] ?? status}</Badge>;
}

export function formatDocumentDate(iso: string): string {
  try {
    return format(new Date(iso), "PPp");
  } catch {
    return iso;
  }
}
