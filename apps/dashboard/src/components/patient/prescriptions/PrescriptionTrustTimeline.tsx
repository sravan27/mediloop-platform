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
    label: "Document uploadé par le patient",
    description: "Le fichier original a été reçu par Mediloop.",
  },
  {
    key: "OCR",
    label: "Analyse OCR",
    description: "Extraction du médecin, patient et médicaments en cours ou terminée.",
  },
  {
    key: "INTEGRITY_PROTECTED",
    label: "Document inchangé depuis l'upload",
    description: "Empreinte SHA-256 enregistrée pour détecter toute modification.",
  },
  {
    key: "DOCTOR_ATTESTATION_REQUESTED",
    label: "Attestation médecin en attente",
    description: "Demande envoyée au médecin externe, si une adresse fiable est disponible.",
  },
  {
    key: "DOCTOR_ATTESTED",
    label: "Médecin externe attesté via tiers de confiance",
    description: "Le médecin a confirmé l'émission via un processus sécurisé.",
  },
  {
    key: "PHARMACY_VERIFIED",
    label: "Vérification pharmacie",
    description: "La pharmacie a consulté le document dans son parcours professionnel.",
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

export function PrescriptionTrustTimeline({
  trustStatus,
  ocrStatus,
}: {
  trustStatus: PrescriptionTrustStatus;
  ocrStatus: string;
}) {
  return (
    <ol className="space-y-4" data-testid="prescription-trust-timeline">
      {TRUST_STEPS.map((step) => {
        const done = stepReached(trustStatus, step.key, ocrStatus);
        const inProgress =
          !done &&
          ((step.key === "OCR" && ocrStatus === "PROCESSING") ||
            (step.key === trustStatus));
        const Icon = done ? CheckCircle2 : inProgress ? Loader2 : Circle;
        return (
          <li key={step.key} className="flex gap-3">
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
            <div>
              <p className="text-sm font-medium">{step.label}</p>
              <p className="text-xs text-muted-foreground">{step.description}</p>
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
    PATIENT_UPLOADED: "Uploadé par le patient",
    OCR_PROCESSED: "OCR traité",
    INTEGRITY_PROTECTED: "Intégrité protégée",
    DOCTOR_ATTESTATION_REQUESTED: "Attestation demandée",
    DOCTOR_ATTESTED: "Médecin attesté",
    PHARMACY_VERIFIED: "Pharmacie consultée",
    REJECTED: "Refusé",
    EXPIRED: "Expiré",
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
