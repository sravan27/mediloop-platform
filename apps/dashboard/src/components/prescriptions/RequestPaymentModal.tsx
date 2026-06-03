/**
 * Frontend PR 6 — request-payment confirmation modal.
 *
 * Wraps the call to `lockOrderForPayment(inboxId)`. The pharmacist
 * sees a short summary of what's about to happen (basket gets locked
 * for assembly + a Stripe checkout session is opened for the
 * patient) but never sees the eventual patient-facing checkout URL.
 *
 * Stripe is the source of truth for paid / unpaid status — we never
 * show a "Mark as paid" CTA, and we never let the pharmacist
 * "confirm" a payment from the UI.
 */

import * as React from "react";

import { getReimbursementAvailabilityLabel } from "@/lib/nationalBillingCopy";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface RequestPaymentModalProps {
  open: boolean;
  submitting?: boolean;
  errorMessage?: string | null;
  /** Slim view of what's about to be charged. Used for the
   *  confirmation copy; we never display Stripe-specific fields. */
  patientDueAmount?: number | null;
  currencyCode?: string | null;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}

function formatAmount(amount: number | null | undefined, ccy?: string | null) {
  if (amount == null) return null;
  if (!ccy) return amount.toFixed(2);
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: ccy,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${ccy}`;
  }
}

export function RequestPaymentModal(props: RequestPaymentModalProps) {
  const {
    open,
    submitting,
    errorMessage,
    patientDueAmount,
    currencyCode,
    onClose,
    onConfirm,
  } = props;

  const formatted = formatAmount(patientDueAmount, currencyCode);
  const reimbursementNote = getReimbursementAvailabilityLabel({
    reimbursementEnabled: false,
    nationalLinkStatus: "not_linked",
    hasClaimReference: false,
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !submitting) onClose();
      }}
    >
      <DialogContent data-testid="request-payment-modal">
        <DialogHeader>
          <DialogTitle>Request payment for this basket?</DialogTitle>
          <DialogDescription>
            The basket will be locked and a secure payment link will be
            opened for the patient. Stripe confirms the actual payment —
            you cannot mark this order as paid manually.
          </DialogDescription>
        </DialogHeader>

        {formatted
          ? (
            <p className="text-sm" data-testid="request-payment-amount">
              Patient due:{" "}
              <span className="font-medium">{formatted}</span>
            </p>
          )
          : (
            <p
              className="text-sm text-muted-foreground"
              data-testid="request-payment-no-amount"
            >
              The patient-due amount will be computed from the basket lines
              you just saved.
            </p>
          )}

        <p
          className="text-xs text-muted-foreground"
          data-testid="request-payment-reimbursement-note"
        >
          {reimbursementNote}
        </p>

        {errorMessage
          ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              data-testid="request-payment-error"
            >
              {errorMessage}
            </div>
          )
          : null}

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            onClick={() => void onConfirm()}
            disabled={submitting}
            data-testid="request-payment-confirm"
          >
            {submitting ? "Requesting…" : "Request payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
