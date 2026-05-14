/**
 * Frontend PR 8 — refill rejection modal.
 *
 * Pops when a prescriber chooses to reject a `pending_doctor_approval`
 * refill request. The backend requires a non-empty `reason`; we
 * enforce that client-side so the user gets immediate feedback.
 *
 * Copy stays clinically neutral — no "non-compliant", no "missed
 * medication", no accusations. The reason is stored on the row and
 * surfaced in the patient notification (the notification handler
 * already strips this out of the push body — see Phase 2 PR 10 —
 * so we are not the surface that needs to redact it; we just keep
 * the wording professional).
 */

import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const MAX_REASON_LENGTH = 1000;

export interface RefillRejectModalProps {
  open: boolean;
  submitting?: boolean;
  /** Backend error message mapped via `pageErrorMessage()`. */
  errorMessage?: string | null;
  /** Field-specific error for `rejectionReason`. */
  reasonFieldError?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

export function RefillRejectModal(props: RefillRejectModalProps) {
  const {
    open,
    submitting,
    errorMessage,
    reasonFieldError,
    onClose,
    onConfirm,
  } = props;

  const [reason, setReason] = React.useState("");
  const [localError, setLocalError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setReason("");
      setLocalError(null);
    }
  }, [open]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length === 0) {
      setLocalError("Please add a short clinical reason before rejecting.");
      return;
    }
    if (trimmed.length > MAX_REASON_LENGTH) {
      setLocalError(
        `Reason is too long — please keep it under ${MAX_REASON_LENGTH} characters.`,
      );
      return;
    }
    setLocalError(null);
    void onConfirm(trimmed);
  }

  const fieldError = reasonFieldError ?? localError ?? null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !submitting) onClose();
      }}
    >
      <DialogContent data-testid="refill-reject-modal">
        <DialogHeader>
          <DialogTitle>Reject refill request</DialogTitle>
          <DialogDescription>
            The patient will be notified that this refill has not been
            approved this cycle. The recurring plan stays as it is —
            the patient (or you) can request another refill on the next
            eligible date.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="space-y-2"
          onSubmit={handleSubmit}
          data-testid="refill-reject-form"
        >
          <Label htmlFor="rejection-reason">Reason</Label>
          <Textarea
            id="rejection-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            placeholder="Short clinical reason — e.g. needs a follow-up consultation first"
            data-testid="rejection-reason"
            aria-invalid={fieldError ? true : undefined}
          />
          {fieldError
            ? (
              <p
                className="text-sm text-destructive"
                data-testid="rejection-reason-error"
                role="alert"
              >
                {fieldError}
              </p>
            )
            : null}

          {errorMessage
            ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                data-testid="refill-reject-error"
              >
                {errorMessage}
              </div>
            )
            : null}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Keep request open
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={submitting}
              data-testid="refill-reject-confirm"
            >
              {submitting ? "Rejecting…" : "Reject refill request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
