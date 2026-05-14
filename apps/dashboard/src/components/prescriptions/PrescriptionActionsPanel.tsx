/**
 * Frontend PR 5 — status- and role-gated action panel for the
 * prescription detail page.
 *
 * Action visibility matrix
 * ----------------------------------------------------------------------
 *   role: prescriber (doctor / vet / cabinet_owner / doctor_owner /
 *                    superadmin)
 *     status === "draft"                   → "Mark as clinically validated"
 *     status === "clinically_validated"    → "Sign prescription"
 *     all other statuses                   → no actions
 *
 *   role: patient (and they own this prescription)
 *     status === "signed"                  → "Send to pharmacy"
 *     all other statuses                   → no actions
 *
 *   role: pharmacist / pharmacy_owner      → no actions here (their
 *                                            workflow lives on /pharmacy)
 *
 * Out of scope for PR 5 — UI must NOT render any of these:
 *   - Payment / checkout / Stripe CTAs
 *   - Delivery / package / QR scan CTAs
 *   - "Submit to official registry" CTAs
 *   - Recurring-plan creation
 *
 * The panel never persists the patient's selected pharmacy back to
 * their default — see `RouteToPharmacyModal` for the per-routing
 * contract.
 */

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileSignature, Truck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { SignConfirmationModal } from "./SignConfirmationModal";
import {
  RouteToPharmacyModal,
  type RouteSelection,
} from "./RouteToPharmacyModal";

import {
  getMyPreferredPharmacy,
  routeToPharmacy,
  signPrescription,
  validatePrescription,
  type ApiPrescription,
} from "@/services/prescriptionsApi";
import {
  fieldErrorsFromApiError,
  pageErrorMessage,
} from "@/lib/prescriptions/prescriptionErrorMessages";

type Role = string | null | undefined;

function isPrescriber(role: Role): boolean {
  return (
    role === "doctor" ||
    role === "veterinarian" ||
    role === "cabinet_owner" ||
    role === "doctor_owner" ||
    role === "superadmin"
  );
}

function isPatientOwnerOf(
  role: Role,
  userId: string | undefined,
  prescription: ApiPrescription,
): boolean {
  return role === "patient" && Boolean(userId) &&
    userId === prescription.patientId;
}

export interface PrescriptionActionsPanelProps {
  prescription: ApiPrescription;
  /** Current user's role from `useAuth().profile`. */
  role: Role;
  /** Current user's id. */
  userId: string | undefined;
  /** Called after any successful action so the host can refetch. */
  onMutated: (next: ApiPrescription | null) => void;
}

export function PrescriptionActionsPanel(
  props: PrescriptionActionsPanelProps,
) {
  const { prescription, role, userId, onMutated } = props;
  const qc = useQueryClient();

  const prescriber = isPrescriber(role);
  const patient = isPatientOwnerOf(role, userId, prescription);

  const canValidate = prescriber && prescription.status === "draft";
  const canSign = prescriber &&
    prescription.status === "clinically_validated";
  const canRoute = patient && prescription.status === "signed";

  // Patient-only side-data: their default pharmacy display name.
  const preferredQuery = useQuery({
    queryKey: ["me", "preferred-pharmacy"],
    queryFn: () => getMyPreferredPharmacy(),
    enabled: canRoute,
    staleTime: 5 * 60_000,
  });

  const [validateBusy, setValidateBusy] = React.useState(false);
  const [validateError, setValidateError] = React.useState<string | null>(null);

  const [signOpen, setSignOpen] = React.useState(false);
  const [signBusy, setSignBusy] = React.useState(false);
  const [signError, setSignError] = React.useState<string | null>(null);

  const [routeOpen, setRouteOpen] = React.useState(false);
  const [routeBusy, setRouteBusy] = React.useState(false);
  const [routePageError, setRoutePageError] = React.useState<string | null>(
    null,
  );
  const [routeFieldError, setRouteFieldError] = React.useState<string | null>(
    null,
  );

  // Hide the whole panel rather than render an empty card when there
  // is nothing actionable for this user / status.
  if (!canValidate && !canSign && !canRoute) {
    return null;
  }

  async function handleValidate() {
    setValidateBusy(true);
    setValidateError(null);
    try {
      const next = await validatePrescription(prescription.id);
      toast.success("Marked as clinically validated");
      await qc.invalidateQueries({
        queryKey: ["prescriptions", "detail", prescription.id],
      });
      onMutated(next);
    } catch (err) {
      setValidateError(pageErrorMessage(err));
    } finally {
      setValidateBusy(false);
    }
  }

  async function handleSign() {
    setSignBusy(true);
    setSignError(null);
    try {
      const next = await signPrescription(prescription.id);
      toast.success("Prescription signed");
      setSignOpen(false);
      await qc.invalidateQueries({
        queryKey: ["prescriptions", "detail", prescription.id],
      });
      onMutated(next);
    } catch (err) {
      setSignError(pageErrorMessage(err));
    } finally {
      setSignBusy(false);
    }
  }

  async function handleRoute(selection: RouteSelection) {
    setRouteBusy(true);
    setRoutePageError(null);
    setRouteFieldError(null);
    try {
      await routeToPharmacy(prescription.id, {
        pharmacyTenantId: selection.kind === "override"
          ? selection.pharmacyTenantId
          : null,
      });
      toast.success("Sent to pharmacy");
      setRouteOpen(false);
      await qc.invalidateQueries({
        queryKey: ["prescriptions", "detail", prescription.id],
      });
      // The backend response is the inbox row, not the prescription;
      // ask the host to refetch the prescription so its status flips
      // to `submitted`/`sent_to_pharmacy` as the backend reflects.
      onMutated(null);
    } catch (err) {
      const fields = fieldErrorsFromApiError(err);
      setRouteFieldError(fields.pharmacyTenantId ?? null);
      setRoutePageError(pageErrorMessage(err));
    } finally {
      setRouteBusy(false);
    }
  }

  return (
    <Card data-testid="prescription-actions-panel">
      <CardHeader>
        <CardTitle className="text-base">Next step</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {canValidate
          ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={handleValidate}
                disabled={validateBusy}
                data-testid="cta-validate"
              >
                <CheckCircle2 className="mr-2 h-4 w-4" />
                {validateBusy ? "Validating…" : "Mark as clinically validated"}
              </Button>
              <p className="text-sm text-muted-foreground">
                Confirms the clinical content is ready for signing.
              </p>
              {validateError
                ? (
                  <p
                    role="alert"
                    className="basis-full text-sm text-destructive"
                    data-testid="validate-error"
                  >
                    {validateError}
                  </p>
                )
                : null}
            </div>
          )
          : null}

        {canSign
          ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => setSignOpen(true)}
                disabled={signBusy}
                data-testid="cta-sign"
              >
                <FileSignature className="mr-2 h-4 w-4" />
                Sign prescription
              </Button>
              <p className="text-sm text-muted-foreground">
                Signing is irreversible — please review the items first.
              </p>
            </div>
          )
          : null}

        {canRoute
          ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => setRouteOpen(true)}
                disabled={routeBusy}
                data-testid="cta-route"
              >
                <Truck className="mr-2 h-4 w-4" />
                Send to pharmacy
              </Button>
              <p className="text-sm text-muted-foreground">
                Choose your default pharmacy, or pick a different one just for
                this prescription.
              </p>
            </div>
          )
          : null}
      </CardContent>

      {canSign
        ? (
          <SignConfirmationModal
            open={signOpen}
            submitting={signBusy}
            errorMessage={signError}
            onClose={() => {
              setSignOpen(false);
              setSignError(null);
            }}
            onConfirm={handleSign}
          />
        )
        : null}

      {canRoute
        ? (
          <RouteToPharmacyModal
            open={routeOpen}
            submitting={routeBusy}
            defaultPharmacy={preferredQuery.data ?? null}
            errorMessage={routePageError}
            fieldErrorMessage={routeFieldError}
            onClose={() => {
              setRouteOpen(false);
              setRoutePageError(null);
              setRouteFieldError(null);
            }}
            onConfirm={handleRoute}
          />
        )
        : null}
    </Card>
  );
}
