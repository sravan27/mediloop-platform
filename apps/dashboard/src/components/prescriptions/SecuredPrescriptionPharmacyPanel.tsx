/**
 * Pharmacy preparation / inbox — secured prescription verify (no delivery QR).
 */

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { format } from "date-fns";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  listSecuredArtifacts,
  verifySecuredPrescriptionAuthenticated,
} from "@/services/prescriptionsApi";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";
import {
  securedArtifactStatusLabel,
  type SecuredArtifactStatus,
} from "@/lib/prescriptions/securedPrescription";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

export interface SecuredRefillPreparationInfo {
  refillRequestId: string;
  securedArtifactId: string | null;
  artifactLifecycleStatus:
    | "valid"
    | "revoked"
    | "superseded"
    | "expired"
    | "unavailable";
}

export interface SecuredPrescriptionPharmacyPanelProps {
  prescriptionId: string;
  prescriptionSecurityLevel?: string | null;
  securedRefill?: SecuredRefillPreparationInfo | null;
}

export function SecuredPrescriptionPharmacyPanel({
  prescriptionId,
  prescriptionSecurityLevel,
  securedRefill,
}: SecuredPrescriptionPharmacyPanelProps) {
  const [verifyError, setVerifyError] = React.useState<string | null>(null);

  const artifactsQuery = useQuery({
    queryKey: ["prescriptions", "secured-artifacts", prescriptionId],
    queryFn: () => listSecuredArtifacts(prescriptionId),
    enabled: Boolean(prescriptionId),
  });

  const verifyMutation = useMutation({
    mutationFn: () => verifySecuredPrescriptionAuthenticated(prescriptionId),
    onError: (e) => setVerifyError(pageErrorMessage(e)),
    onSuccess: () => setVerifyError(null),
  });

  const hasArtifacts = (artifactsQuery.data?.artifacts?.length ?? 0) > 0;
  const isSecured =
    prescriptionSecurityLevel === "mediloop_secured" || hasArtifacts;

  if (
    !isSecured &&
    !artifactsQuery.isLoading &&
    !artifactsQuery.isError
  ) {
    return null;
  }
  const verifyResult = verifyMutation.data;

  return (
    <Card data-testid="pharmacy-secured-prescription-panel">
      <CardHeader className="flex flex-row items-center justify-between gap-2 py-3">
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-violet-700" />
          Mediloop secured prescription
        </CardTitle>
        <Badge
          variant="secondary"
          className="bg-violet-100 text-violet-900"
          data-testid="pharmacy-secured-badge"
        >
          Secured
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Level 2 verification only — not an official CPAM/CNS national code.
          Handoff barcodes are not shown on this screen.
        </p>

        {securedRefill ? (
          <div
            className="rounded-md border border-violet-200 bg-violet-50/50 p-2 text-xs"
            data-testid="pharmacy-secured-refill-cycle"
          >
            <p className="font-medium text-violet-900">Secured refill cycle</p>
            <p className="text-muted-foreground mt-0.5">
              Refill authorization{" "}
              {securedRefill.securedArtifactId
                ? securedArtifactStatusLabel(
                  securedRefill.artifactLifecycleStatus as SecuredArtifactStatus,
                )
                : "unavailable"}
              {securedRefill.artifactLifecycleStatus === "superseded"
                ? " — a newer cycle may exist on this prescription."
                : ""}
            </p>
          </div>
        ) : null}

        {hasArtifacts ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="pharmacy-verify-secured-prescription"
            disabled={verifyMutation.isPending}
            onClick={() => verifyMutation.mutate()}
          >
            {verifyMutation.isPending
              ? "Verifying…"
              : "Verify secured prescription"}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            No secured artifacts on file for this prescription.
          </p>
        )}

        {verifyError ? (
          <p className="text-sm text-destructive" role="alert">
            {verifyError}
          </p>
        ) : null}

        {verifyResult ? (
          <dl
            className="grid gap-2 rounded-md border bg-muted/30 p-3 text-sm"
            data-testid="pharmacy-secured-verify-result"
          >
            <div>
              <dt className="text-xs text-muted-foreground">Verification</dt>
              <dd className="font-medium">
                {securedArtifactStatusLabel(
                  verifyResult.result as SecuredArtifactStatus,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Artifact status</dt>
              <dd>
                {securedArtifactStatusLabel(
                  verifyResult.artifactStatus as SecuredArtifactStatus,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Created</dt>
              <dd>{formatDate(verifyResult.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Expires</dt>
              <dd>{formatDate(verifyResult.expiresAt)}</dd>
            </div>
            {verifyResult.lineItemCount != null ? (
              <div>
                <dt className="text-xs text-muted-foreground">Line items</dt>
                <dd className="tabular-nums">{verifyResult.lineItemCount}</dd>
              </div>
            ) : null}
            {verifyResult.payloadHashPrefix ? (
              <div>
                <dt className="text-xs text-muted-foreground">Payload hash</dt>
                <dd className="font-mono text-xs">
                  {verifyResult.payloadHashPrefix}…
                </dd>
              </div>
            ) : null}
            {!verifyResult.hasSignedPdfArtifact ? (
              <p className="text-xs text-muted-foreground col-span-2">
                {verifyResult.signedPdfPlaceholderNote}
              </p>
            ) : null}
          </dl>
        ) : null}
      </CardContent>
    </Card>
  );
}
