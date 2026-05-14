/**
 * Frontend PR 5 — confirmation modal wrapping the doctor-side
 * sign action.
 *
 * Why this modal exists
 * ----------------------------------------------------------------------
 * Signing is the irreversible step that transitions a prescription
 * from `clinically_validated` to `signed`. Once signed, the doctor
 * can no longer edit it via the drafting routes. We force a single
 * explicit confirmation so an accidental click does not consume that
 * one-way door.
 *
 * Official-submission disclosure
 * ----------------------------------------------------------------------
 * Until the official France CPAM registry integration ships (gated
 * behind `VITE_PRESCRIPTION_OFFICIAL_SUBMISSION_ENABLED`), the modal
 * surfaces a short, clear note that this signature is the Mediloop
 * digital signature only — *not* the official prescription submission.
 *
 *   - When the flag is OFF (default): show the disclosure.
 *   - When the flag is ON: the disclosure disappears.
 *   - Either way, the modal NEVER renders a QR code (fake or real).
 *
 * The QR delivery flow lives on the package/delivery side and never
 * leaks here.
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

import { isOfficialSubmissionEnabled } from "@/lib/prescriptions/officialSubmission";

export interface SignConfirmationModalProps {
  open: boolean;
  submitting?: boolean;
  /** Already mapped to safe user copy via prescriptionErrorMessages. */
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  /** Optional override for tests. Defaults to the real env flag. */
  officialSubmissionEnabled?: boolean;
}

export function SignConfirmationModal({
  open,
  submitting,
  errorMessage,
  onClose,
  onConfirm,
  officialSubmissionEnabled,
}: SignConfirmationModalProps) {
  const enabled = officialSubmissionEnabled ?? isOfficialSubmissionEnabled();

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent data-testid="sign-confirmation-modal">
        <DialogHeader>
          <DialogTitle>Sign this prescription</DialogTitle>
          <DialogDescription>
            Signing finalises the clinical content. Once signed, the
            prescription can no longer be edited.
          </DialogDescription>
        </DialogHeader>

        {!enabled
          ? (
            <div
              role="note"
              className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
              data-testid="official-submission-note"
            >
              <p className="font-medium">Mediloop signature only</p>
              <p className="mt-1">
                This signs the Mediloop prescription. Official prescription
                submission is not enabled yet.
              </p>
            </div>
          )
          : null}

        {errorMessage
          ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              data-testid="sign-modal-error"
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
            onClick={() => void onConfirm()}
            disabled={submitting}
            data-testid="sign-confirm"
          >
            {submitting ? "Signing…" : "Sign prescription"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
