/**
 * Frontend PR 6 — per-row inbox actions.
 *
 * Renders the primary CTA appropriate for the inbox row's current
 * status:
 *
 *   received       → Accept   /  Reject…
 *   accepted       → Open preparation (lands on the preparation page,
 *                     which owns the "Start preparation" CTA)
 *   preparing      → Open preparation
 *   ready          → View preparation (already supported pre-PR-6)
 *
 * For statuses outside that set we render an em-dash, same as the
 * read-only PR-2 baseline.
 *
 * The reject flow opens a confirmation modal; the accept call fires
 * straight away — backend already idempotently rejects re-accepts
 * with `invalid_inbox_status`, which the global error renderer
 * surfaces with friendly copy.
 */

import * as React from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { toast } from "sonner";

import {
  acceptPharmacyInbox,
  rejectPharmacyInbox,
  type ApiPharmacyInboxItem,
} from "@/services/pharmacyApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import {
  fieldErrorsFromApiError,
  pageErrorMessage,
} from "@/lib/prescriptions/prescriptionErrorMessages";
import { RejectInboxModal } from "./RejectInboxModal";

export interface PharmacyInboxRowActionsProps {
  inbox: ApiPharmacyInboxItem;
  /** Called after a successful accept/reject so the parent can refetch
   *  its inbox query. */
  onMutated: () => void;
}

export function PharmacyInboxRowActions(props: PharmacyInboxRowActionsProps) {
  const { inbox, onMutated } = props;
  const navigate = useNavigate();

  const [accepting, setAccepting] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejecting, setRejecting] = React.useState(false);
  const [rejectPageError, setRejectPageError] = React.useState<string | null>(
    null,
  );
  const [rejectFieldError, setRejectFieldError] = React.useState<string | null>(
    null,
  );

  const canAcceptOrReject = inbox.status === "received";
  const canOpenPreparation = inbox.status === "accepted" ||
    inbox.status === "preparing" ||
    inbox.status === "ready";

  async function onAccept() {
    setAccepting(true);
    try {
      await acceptPharmacyInbox(inbox.id);
      toast.success("Prescription accepted");
      onMutated();
    } catch (err) {
      toast.error(
        err instanceof PrescriptionsApiError
          ? pageErrorMessage(err) ??
            "Could not accept the prescription."
          : "Could not accept the prescription.",
      );
    } finally {
      setAccepting(false);
    }
  }

  async function onConfirmReject(reason: string) {
    setRejecting(true);
    setRejectPageError(null);
    setRejectFieldError(null);
    try {
      await rejectPharmacyInbox(inbox.id, reason);
      toast.success("Prescription rejected");
      setRejectOpen(false);
      onMutated();
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        const fields = fieldErrorsFromApiError(err);
        if (fields.rejectionReason) {
          setRejectFieldError(fields.rejectionReason);
        } else {
          setRejectPageError(
            pageErrorMessage(err) ?? "Could not reject this prescription.",
          );
        }
      } else {
        setRejectPageError("Could not reject this prescription.");
      }
    } finally {
      setRejecting(false);
    }
  }

  if (canAcceptOrReject) {
    return (
      <div
        className="flex items-center justify-end gap-2"
        data-testid="inbox-row-actions-received"
      >
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            navigate(`/pharmacy/prescriptions/${inbox.id}/preparation`)}
          data-testid="inbox-review"
        >
          Review
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setRejectOpen(true)}
          data-testid="inbox-reject-open"
        >
          Reject…
        </Button>
        <Button
          size="sm"
          onClick={() => void onAccept()}
          disabled={accepting}
          data-testid="inbox-accept"
        >
          {accepting ? "Accepting…" : "Accept"}
        </Button>

        <RejectInboxModal
          open={rejectOpen}
          submitting={rejecting}
          errorMessage={rejectPageError}
          fieldErrorMessage={rejectFieldError}
          onClose={() => {
            if (!rejecting) {
              setRejectOpen(false);
              setRejectPageError(null);
              setRejectFieldError(null);
            }
          }}
          onConfirm={onConfirmReject}
        />
      </div>
    );
  }

  if (canOpenPreparation) {
    return (
      <div
        className="flex items-center justify-end"
        data-testid="inbox-row-actions-open-preparation"
      >
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            navigate(`/pharmacy/prescriptions/${inbox.id}/preparation`)}
          data-testid="inbox-open-preparation"
        >
          Open preparation
        </Button>
      </div>
    );
  }

  return <span className="text-xs text-muted-foreground">—</span>;
}
