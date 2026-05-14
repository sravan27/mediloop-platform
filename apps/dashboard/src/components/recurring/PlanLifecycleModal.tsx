/**
 * Frontend PR 8 — recurring-plan lifecycle confirmation modal.
 *
 * Backs the four lifecycle transitions:
 *
 *   pause   — temporarily stop refill reminders (reversible)
 *   resume  — restart reminders on a paused plan (reversible)
 *   end     — clinical end-of-treatment (irreversible, optional reason)
 *   cancel  — wrong plan / mistake (irreversible, optional reason)
 *
 * Copy is action-specific and intentionally non-accusatory. End and
 * Cancel are irreversible at the backend so we always require an
 * explicit confirmation; Pause and Resume are reversible and only
 * need a single-click confirmation (no reason field). Each variant
 * uses the destructive button style for end / cancel and the default
 * style for pause / resume.
 *
 * The component does NOT own the API call; the parent passes
 * `onConfirm(reason | null)` so error surfacing stays consistent
 * with the other PR 8 modals.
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

export type PlanLifecycleAction = "pause" | "resume" | "end" | "cancel";

interface ActionCopy {
  title: string;
  description: string;
  cta: string;
  submittingCta: string;
  destructive: boolean;
  /** End / cancel surface an optional reason input. Pause / resume don't. */
  showReason: boolean;
  reasonHint?: string;
}

const ACTION_COPY: Record<PlanLifecycleAction, ActionCopy> = {
  pause: {
    title: "Pause refill reminders",
    description:
      "Reminders and refill cycles will stop until you resume the plan. The plan itself stays in place.",
    cta: "Pause plan",
    submittingCta: "Pausing…",
    destructive: false,
    showReason: false,
  },
  resume: {
    title: "Resume refill reminders",
    description:
      "Refill reminders will start again on the next eligible date.",
    cta: "Resume plan",
    submittingCta: "Resuming…",
    destructive: false,
    showReason: false,
  },
  end: {
    title: "End this recurring plan",
    description:
      "Use this when the treatment is complete. The plan stops permanently — patients can no longer request refills against it.",
    cta: "End plan",
    submittingCta: "Ending…",
    destructive: true,
    showReason: true,
    reasonHint:
      "Optional clinical reason — kept on the plan for your records.",
  },
  cancel: {
    title: "Cancel this recurring plan",
    description:
      "Use this if the plan was set up by mistake. The plan stops permanently and is marked as cancelled. No refills can be requested against it.",
    cta: "Cancel plan",
    submittingCta: "Cancelling…",
    destructive: true,
    showReason: true,
    reasonHint:
      "Optional reason — captures why the plan was cancelled.",
  },
};

export interface PlanLifecycleModalProps {
  action: PlanLifecycleAction;
  open: boolean;
  submitting?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (reason: string | null) => Promise<void> | void;
}

export function PlanLifecycleModal(props: PlanLifecycleModalProps) {
  const { action, open, submitting, errorMessage, onClose, onConfirm } = props;
  const copy = ACTION_COPY[action];

  const [reason, setReason] = React.useState("");

  React.useEffect(() => {
    if (!open) setReason("");
  }, [open]);

  function handleSubmit() {
    const trimmed = reason.trim();
    void onConfirm(copy.showReason && trimmed.length > 0 ? trimmed : null);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !submitting) onClose();
      }}
    >
      <DialogContent data-testid={`plan-lifecycle-modal-${action}`}>
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        {copy.showReason
          ? (
            <div className="space-y-1">
              <Label htmlFor="plan-lifecycle-reason">Reason (optional)</Label>
              <Textarea
                id="plan-lifecycle-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="optional"
                data-testid={`plan-lifecycle-reason-${action}`}
              />
              {copy.reasonHint
                ? (
                  <p className="text-xs text-muted-foreground">
                    {copy.reasonHint}
                  </p>
                )
                : null}
            </div>
          )
          : null}

        {errorMessage
          ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              data-testid={`plan-lifecycle-error-${action}`}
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
            Keep as is
          </Button>
          <Button
            type="button"
            variant={copy.destructive ? "destructive" : "default"}
            onClick={handleSubmit}
            disabled={submitting}
            data-testid={`plan-lifecycle-confirm-${action}`}
          >
            {submitting ? copy.submittingCta : copy.cta}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
