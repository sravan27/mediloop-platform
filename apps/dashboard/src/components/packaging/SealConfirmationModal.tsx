/**
 * Frontend PR 7 — seal confirmation modal.
 *
 * Pops up before the pharmacist clicks the irreversible "Seal
 * package" button. The copy makes the one-shot QR contract
 * explicit so nobody seals "just to see what happens".
 *
 * The modal does not own the API call — the parent passes
 * `onConfirm` which fires once the user clicks the destructive
 * confirm action. Any backend error is surfaced through
 * `errorMessage`.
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface SealConfirmationModalProps {
  open: boolean;
  submitting?: boolean;
  errorMessage?: string | null;
  /** "Seal package" for the initial seal, "Re-seal package" when
   *  the existing token has expired. The destructive confirm copy
   *  changes accordingly. */
  mode?: "seal" | "reseal";
  onClose: () => void;
  onConfirm: (input: {
    tamperEvidentSealCode?: string | null;
  }) => Promise<void> | void;
}

export function SealConfirmationModal(props: SealConfirmationModalProps) {
  const {
    open,
    submitting,
    errorMessage,
    mode = "seal",
    onClose,
    onConfirm,
  } = props;

  const [sealCode, setSealCode] = React.useState("");

  React.useEffect(() => {
    if (!open) setSealCode("");
  }, [open]);

  const title = mode === "reseal"
    ? "Re-seal this package?"
    : "Seal this package?";
  const cta = mode === "reseal" ? "Re-seal package" : "Seal package";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !submitting) onClose();
      }}
    >
      <DialogContent data-testid="seal-confirmation-modal">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Sealing locks the package contents and Mediloop issues a
            one-time delivery QR. The QR is shown to you on the next
            screen <strong>exactly once</strong>. Save or print it
            then — refreshing or leaving will permanently hide it.
            Re-sealing is only allowed after the token expires and
            only if the courier hasn't picked the package up yet.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1">
          <Label htmlFor="tamper-evident-seal-code">
            Tamper-evident seal code (optional)
          </Label>
          <Input
            id="tamper-evident-seal-code"
            value={sealCode}
            onChange={(e) => setSealCode(e.target.value)}
            placeholder="e.g. SEAL-0042"
            data-testid="seal-code-input"
          />
          <p className="text-xs text-muted-foreground">
            Recorded against the package so it can be cross-checked
            against the physical seal during delivery.
          </p>
        </div>

        {errorMessage
          ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              data-testid="seal-modal-error"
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
            onClick={() =>
              void onConfirm({
                tamperEvidentSealCode: sealCode.trim() === ""
                  ? null
                  : sealCode.trim(),
              })}
            disabled={submitting}
            data-testid="seal-confirm"
          >
            {submitting ? "Sealing…" : cta}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
