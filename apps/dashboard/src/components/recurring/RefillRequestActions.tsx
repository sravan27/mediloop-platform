/**
 * Frontend PR 8 — refill request action row.
 *
 * Renders Approve / Reject inline next to a single refill request,
 * but only when:
 *   1. the viewer is a prescriber (doctor | veterinarian | superadmin),
 *   2. the request is still in `pending_doctor_approval`.
 *
 * Patients and pharmacy / delivery / admin roles never see these
 * controls; for them the panel collapses to `null`.
 *
 * Approve hits `POST /api/refill-requests/:id/approve` with no body
 * — backend resolves the pharmacy via the request row or the
 * patient's preferred pharmacy. If neither is set the backend
 * returns `missing_pharmacy_tenant_id` which we surface verbatim;
 * the prescriber resolves it via the patient's profile flow rather
 * than overriding pharmacy here. This keeps PR 5's "routing is
 * patient-controlled" invariant intact.
 *
 * Reject uses `RefillRejectModal` and requires a non-empty reason.
 * The reason is stored on the row and surfaced to the patient via
 * the standard notification handler (PR 10 already strips it out of
 * push bodies; we just render it on the doctor's own screen).
 */

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { RefillRejectModal } from "@/components/recurring/RefillRejectModal";
import {
  approveRefillRequest,
  rejectRefillRequest,
  type ApiRefillRequest,
} from "@/services/recurringApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import {
  fieldErrorsFromApiError,
  pageErrorMessage,
} from "@/lib/prescriptions/prescriptionErrorMessages";

export interface RefillRequestActionsProps {
  refill: ApiRefillRequest;
  /** Viewer's role from `useAuth().userRole`. Lowercase or
   *  mixed-case are both accepted. */
  role: string | undefined;
  /** Fires after a successful approve / reject so the parent can
   *  invalidate caches and refetch the timeline. */
  onMutated?: () => void;
}

const PRESCRIBER_ROLES = new Set(["doctor", "veterinarian", "superadmin"]);

export function RefillRequestActions(props: RefillRequestActionsProps) {
  const { refill, role, onMutated } = props;
  const lowerRole = (role ?? "").toLowerCase();
  const isPrescriber = PRESCRIBER_ROLES.has(lowerRole);

  const [approving, setApproving] = React.useState(false);
  const [rejecting, setRejecting] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectPageError, setRejectPageError] = React.useState<string | null>(
    null,
  );
  const [rejectFieldError, setRejectFieldError] = React.useState<string | null>(
    null,
  );

  if (!isPrescriber) return null;
  if (refill.status !== "pending_doctor_approval") return null;

  async function handleApprove() {
    setApproving(true);
    try {
      const result = await approveRefillRequest(refill.id);
      toast.success(
        result.securedRefillMinted
          ? "Refill approved — new Mediloop verification link created for pharmacy"
          : "Refill approved and sent to pharmacy",
      );
      onMutated?.();
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        toast.error(pageErrorMessage(err) ?? "Could not approve this refill.");
      } else {
        toast.error("Could not approve this refill.");
      }
    } finally {
      setApproving(false);
    }
  }

  async function handleRejectConfirm(reason: string) {
    setRejecting(true);
    setRejectPageError(null);
    setRejectFieldError(null);
    try {
      await rejectRefillRequest(refill.id, { reason });
      toast.success("Refill request rejected");
      setRejectOpen(false);
      onMutated?.();
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        const fieldErrors = fieldErrorsFromApiError(err);
        if (fieldErrors.rejectionReason) {
          setRejectFieldError(fieldErrors.rejectionReason);
        } else {
          setRejectPageError(
            pageErrorMessage(err) ?? "Could not reject this refill.",
          );
        }
      } else {
        setRejectPageError("Could not reject this refill.");
      }
    } finally {
      setRejecting(false);
    }
  }

  return (
    <>
      <div
        className="flex flex-wrap items-center gap-2"
        data-testid={`refill-actions-${refill.id}`}
      >
        <Button
          size="sm"
          onClick={() => void handleApprove()}
          disabled={approving || rejecting}
          data-testid="refill-approve"
        >
          {approving ? "Approving…" : "Approve refill and send to pharmacy"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setRejectOpen(true)}
          disabled={approving || rejecting}
          data-testid="refill-reject-open"
        >
          Reject refill request
        </Button>
      </div>

      <RefillRejectModal
        open={rejectOpen}
        submitting={rejecting}
        errorMessage={rejectPageError}
        reasonFieldError={rejectFieldError}
        onClose={() => {
          if (!rejecting) {
            setRejectOpen(false);
            setRejectPageError(null);
            setRejectFieldError(null);
          }
        }}
        onConfirm={(r) => void handleRejectConfirm(r)}
      />
    </>
  );
}
