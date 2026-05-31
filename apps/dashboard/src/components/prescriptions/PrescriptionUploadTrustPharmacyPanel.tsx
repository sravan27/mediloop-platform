/**
 * Pharmacy preparation — informational panel for patient-uploaded Rx trust.
 */

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { FileUp, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PrescriptionTrustStatusBadge,
  PrescriptionTrustTimeline,
} from "@/components/patient/prescriptions/PrescriptionTrustTimeline";
import {
  acknowledgeUploadedDocumentTrust,
  getUploadedDocumentTrust,
  type ApiUploadedDocumentTrust,
} from "@/services/pharmacyApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { toast } from "@/components/ui/use-toast";
import type { PrescriptionTrustStatus } from "@/services/prescriptionDocumentsApi";

export interface PrescriptionUploadTrustPharmacyPanelProps {
  inboxId: string;
  /** Optional seed from preparation snapshot to avoid an extra fetch. */
  initialTrust?: ApiUploadedDocumentTrust | null;
}

export function PrescriptionUploadTrustPharmacyPanel({
  inboxId,
  initialTrust,
}: PrescriptionUploadTrustPharmacyPanelProps) {
  const queryClient = useQueryClient();

  const trustQuery = useQuery({
    queryKey: ["pharmacy", "uploaded-document-trust", inboxId],
    queryFn: () => getUploadedDocumentTrust(inboxId),
    initialData: initialTrust ?? undefined,
  });

  const acknowledgeMutation = useMutation({
    mutationFn: () => acknowledgeUploadedDocumentTrust(inboxId),
    onSuccess: (trust) => {
      queryClient.setQueryData(
        ["pharmacy", "uploaded-document-trust", inboxId],
        trust,
      );
      void queryClient.invalidateQueries({
        queryKey: ["pharmacy", "preparation", inboxId],
      });
      toast({
        title: "Review recorded",
        description:
          "Your review is logged. Final dispensing verification remains your professional responsibility.",
      });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Could not record review",
        description:
          err instanceof PrescriptionsApiError
            ? err.message
            : "Please try again.",
      });
    },
  });

  if (trustQuery.isLoading) return null;
  if (trustQuery.isError || !trustQuery.data) return null;

  const trust = trustQuery.data;

  return (
    <Card data-testid="pharmacy-upload-trust-panel">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg">
              <FileUp className="h-5 w-5 text-muted-foreground" />
              Patient-uploaded prescription
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Informational trust signals — not automatic authentication.
            </p>
          </div>
          <PrescriptionTrustStatusBadge
            status={trust.trustStatus as PrescriptionTrustStatus}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {trust.linkSource === "patient_latest" ? (
          <div
            className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
            data-testid="upload-trust-link-warning"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Showing the patient&apos;s most recent upload — not explicitly
              linked to this e-prescription. Confirm the document matches this
              order before dispensing.
            </p>
          </div>
        ) : null}

        <PrescriptionTrustTimeline
          trustStatus={trust.trustStatus as PrescriptionTrustStatus}
          ocrStatus={trust.ocrStatus}
        />

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">
              Uploaded
            </dt>
            <dd>{format(new Date(trust.uploadedAt), "PPp")}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">
              SHA-256
            </dt>
            <dd>
              <code className="break-all text-xs">{trust.originalFileHash}</code>
            </dd>
          </div>
          {trust.ocrExtract?.doctorName || trust.ocrExtract?.doctorEmail ? (
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                OCR prescriber hint
              </dt>
              <dd className="space-y-1">
                {trust.ocrExtract.doctorName ? (
                  <p>{trust.ocrExtract.doctorName}</p>
                ) : null}
                {trust.ocrExtract.doctorEmail ? (
                  <p className="text-muted-foreground">
                    {trust.ocrExtract.doctorEmail}
                  </p>
                ) : null}
              </dd>
            </div>
          ) : null}
          {trust.doctorAttestation ? (
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Doctor attestation
              </dt>
              <dd className="flex flex-wrap items-center gap-2">
                {trust.doctorAttestation.status === "attested" ? (
                  <Badge className="bg-emerald-600">Doctor confirmed issuance</Badge>
                ) : (
                  <Badge variant="outline">{trust.doctorAttestation.status}</Badge>
                )}
                <span className="text-muted-foreground">
                  {trust.doctorAttestation.doctorEmail}
                </span>
                {trust.doctorAttestation.attestedAt ? (
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(trust.doctorAttestation.attestedAt), "PPp")}
                  </span>
                ) : null}
              </dd>
            </div>
          ) : null}
        </dl>

        {trust.originalFileUrl ? (
          <Button variant="outline" size="sm" asChild>
            <a
              href={trust.originalFileUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              View original upload
            </a>
          </Button>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          {trust.pharmacyReviewed ? (
            <Badge className="bg-emerald-600">Pharmacy review recorded</Badge>
          ) : (
            <Button
              size="sm"
              disabled={acknowledgeMutation.isPending}
              onClick={() => acknowledgeMutation.mutate()}
              data-testid="acknowledge-upload-trust"
            >
              {acknowledgeMutation.isPending
                ? "Recording…"
                : "Record pharmacy review"}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            Recording review does not replace your professional verification
            obligations.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
