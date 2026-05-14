/**
 * Frontend PR 6 — reject-inbox confirmation modal.
 *
 * Mirrors the cancel-draft modal pattern from PR 4 but tailored to
 * the pharmacy reject flow. A free-text reason is required (the
 * backend caps it at 1,000 chars; we hint at that locally to avoid
 * a round-trip).
 *
 * The page wraps the actual `rejectPharmacyInbox()` call and passes
 * any already-mapped backend error message in via `errorMessage`.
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

export interface RejectInboxModalProps {
  open: boolean;
  submitting?: boolean;
  errorMessage?: string | null;
  fieldErrorMessage?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

const MAX_REASON_LENGTH = 1000;

export function RejectInboxModal(props: RejectInboxModalProps) {
  const {
    open,
    submitting,
    errorMessage,
    fieldErrorMessage,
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

  async function handleConfirm() {
    const trimmed = reason.trim();
    if (trimmed.length === 0) {
      setLocalError("Please add a short reason so the prescriber knows why.");
      return;
    }
    if (trimmed.length > MAX_REASON_LENGTH) {
      setLocalError("Please keep the reason under 1,000 characters.");
      return;
    }
    setLocalError(null);
    await onConfirm(trimmed);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent data-testid="reject-inbox-modal">
        <DialogHeader>
          <DialogTitle>Reject this prescription</DialogTitle>
          <DialogDescription>
            The prescriber will see the reason you provide here. The patient
            can then re-route the prescription to a different pharmacy.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="reject-reason">Reason</Label>
          <Textarea
            id="reject-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. medication out of stock, prescription unclear, …"
            rows={4}
            maxLength={MAX_REASON_LENGTH}
            data-testid="reject-reason-input"
          />
          {(localError ?? fieldErrorMessage)
            ? (
              <p
                className="text-sm text-destructive"
                data-error-field="rejectionReason"
              >
                {localError ?? fieldErrorMessage}
              </p>
            )
            : null}
        </div>

        {errorMessage
          ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              data-testid="reject-modal-page-error"
            >
              {errorMessage}
            </div>
          )
          : null}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => void handleConfirm()}
            disabled={submitting}
            data-testid="reject-confirm"
          >
            {submitting ? "Rejecting…" : "Reject prescription"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
