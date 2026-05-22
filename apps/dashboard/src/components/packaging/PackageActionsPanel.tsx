/**
 * Frontend PR 7 — pharmacist seal / re-seal action panel.
 *
 * Decides which CTA (if any) the pharmacist sees based on the
 * package + delivery state returned by
 * `GET /api/pharmacy/packages/:packageId`:
 *
 *   created  → "Seal package"
 *   sealed   + delivery exists
 *            + token expired
 *            + delivery status ∈ {pending_assignment, assigned}
 *                                  → "Re-seal package"
 *
 * Any other state hides the panel — re-sealing a package whose
 * courier already picked it up would silently invalidate the trip,
 * and the backend rejects it with `delivery_in_progress` anyway.
 *
 * On a successful seal (initial or re-seal) the panel:
 *   1. shows the one-time QR via `OneTimeQrPanel`
 *   2. holds the raw token in component state only (never persists
 *      to storage, never logs it)
 *   3. lets the user "Acknowledge & hide" which drops the result
 *      from state. The next render re-fetches the read endpoint —
 *      which doesn't return the raw token — so the QR is gone.
 */

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { CourierHandoverWarning } from "@/components/packaging/CourierHandoverWarning";
import { OneTimeQrPanel } from "@/components/packaging/OneTimeQrPanel";
import { SealConfirmationModal } from "@/components/packaging/SealConfirmationModal";
import {
  sealPharmacyPackage,
  type ApiSealPackageResult,
  type SealPackageBody,
} from "@/services/packagingApi";
import type { ApiPharmacyPackageView } from "@/services/ordersApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";

export interface PackageActionsPanelProps {
  packageId: string;
  data: ApiPharmacyPackageView;
  /** Fires after a successful seal so the parent can refetch the
   *  read endpoint and update the timeline. */
  onMutated?: () => void;
}

function tokenIsExpired(tokenExpiresAt: string | null | undefined): boolean {
  if (!tokenExpiresAt) return true;
  const t = Date.parse(tokenExpiresAt);
  if (Number.isNaN(t)) return true;
  return t <= Date.now();
}

function deliveryAllowsReseal(
  status: string | null | undefined,
): boolean {
  return status === "pending_assignment" || status === "assigned";
}

export function PackageActionsPanel(props: PackageActionsPanelProps) {
  const { packageId, data, onMutated } = props;
  const { package: pkg, delivery, courierHandover } = data;

  const [modalOpen, setModalOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Held in component state ONLY. We never store this in
  // localStorage / sessionStorage / cookies and never log it.
  const [sealResult, setSealResult] = React.useState<
    ApiSealPackageResult | null
  >(null);

  const canSeal = pkg.status === "created";
  const canReseal = pkg.status === "sealed" &&
    delivery != null &&
    tokenIsExpired(delivery.tokenExpiresAt) &&
    deliveryAllowsReseal(delivery.status);

  if (!canSeal && !canReseal && sealResult === null) {
    return null;
  }

  const mode: "seal" | "reseal" = canReseal ? "reseal" : "seal";

  async function handleConfirm(input: { tamperEvidentSealCode?: string | null }) {
    setSubmitting(true);
    setError(null);
    try {
      const body: SealPackageBody = {
        tamperEvidentSealCode: input.tamperEvidentSealCode ?? null,
      };
      const result = await sealPharmacyPackage(packageId, body);
      setSealResult(result);
      setModalOpen(false);
      toast.success(
        mode === "reseal" ? "Package re-sealed" : "Package sealed",
      );
      onMutated?.();
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        setError(pageErrorMessage(err) ?? "Could not seal the package.");
      } else {
        setError("Could not seal the package.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleAcknowledge() {
    setSealResult(null);
    onMutated?.();
  }

  return (
    <>
      {courierHandover && pkg.status === "sealed" ? (
        <CourierHandoverWarning
          warningMessage={courierHandover.warningMessage}
          courierDisplayName={courierHandover.courierDisplayName}
          assignmentConfirmed={courierHandover.assignmentConfirmed}
          slaStatus={courierHandover.slaStatus}
        />
      ) : null}
      {sealResult
        ? (
          <OneTimeQrPanel
            qrPayload={sealResult.qrPayload}
            rawToken={sealResult.rawToken}
            tokenExpiresAt={sealResult.tokenExpiresAt}
            onAcknowledge={handleAcknowledge}
          />
        )
        : (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                {canReseal ? "Re-seal package" : "Seal package"}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {canReseal
                  ? "The current QR token has expired and the courier hasn't picked the package up yet. You can issue a fresh QR."
                  : "Sealing locks the package and issues a one-time delivery QR. The QR is shown once — save or print it on the next screen."}
              </p>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() => setModalOpen(true)}
                data-testid="open-seal-modal"
              >
                {canReseal ? "Re-seal package" : "Seal package"}
              </Button>
            </CardContent>
          </Card>
        )}

      <SealConfirmationModal
        open={modalOpen}
        submitting={submitting}
        errorMessage={error}
        mode={mode}
        onClose={() => {
          if (!submitting) {
            setModalOpen(false);
            setError(null);
          }
        }}
        onConfirm={handleConfirm}
      />
    </>
  );
}
