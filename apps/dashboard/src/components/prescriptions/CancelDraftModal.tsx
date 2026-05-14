/**
 * Frontend PR 4 — confirmation modal for cancelling a draft prescription.
 *
 * The PATCH route accepts a `cancellationReason` string. We make this
 * field MANDATORY in the UI (backend allows null but we want auditable
 * justification for every doctor-initiated cancellation).
 *
 * The modal is intentionally narrow and supportive — never accusatory
 * — because cancelling a draft is a routine clinical action. The
 * server-mapped error (if any) renders inline so the user can correct
 * and retry without losing context.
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

export interface CancelDraftModalProps {
  open: boolean;
  submitting?: boolean;
  /** Page-level error string already mapped via prescriptionErrorMessages. */
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

export function CancelDraftModal({
  open,
  submitting,
  errorMessage,
  onClose,
  onConfirm,
}: CancelDraftModalProps) {
  const [reason, setReason] = React.useState("");
  const [localError, setLocalError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setReason("");
      setLocalError(null);
    }
  }, [open]);

  async function handleConfirm() {
    if (!reason.trim()) {
      setLocalError("Please give a short reason for cancelling this draft.");
      return;
    }
    setLocalError(null);
    await onConfirm(reason.trim());
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent data-testid="cancel-draft-modal">
        <DialogHeader>
          <DialogTitle>Cancel this draft prescription</DialogTitle>
          <DialogDescription>
            The draft will be marked as cancelled. This cannot be undone, but
            it does not affect anything that was already prescribed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="cancel-reason">Reason for cancelling</Label>
          <Textarea
            id="cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="e.g. switched to a different medication"
            aria-invalid={Boolean(localError ?? errorMessage)}
          />
          {(localError ?? errorMessage) ? (
            <p
              className="text-sm text-destructive"
              data-error-field="cancellationReason"
            >
              {localError ?? errorMessage}
            </p>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Keep draft
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting ? "Cancelling…" : "Cancel draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
