import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface SecuredPrescriptionConfirmationModalProps {
  open: boolean;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function SecuredPrescriptionConfirmationModal({
  open,
  submitting,
  errorMessage,
  onClose,
  onConfirm,
}: SecuredPrescriptionConfirmationModalProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent data-testid="secured-prescription-confirm-modal">
        <DialogHeader>
          <DialogTitle>Create Mediloop secured prescription</DialogTitle>
          <DialogDescription>
            This creates a Mediloop secured prescription: digitally signed,
            tamper-evident, and verifiable via a Mediloop QR link. It is{" "}
            <strong>not</strong> an official CPAM, CNAM, CNS, or DSP national
            ePrescription submission.
          </DialogDescription>
        </DialogHeader>
        {errorMessage ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={onConfirm}
            disabled={submitting}
            data-testid="secured-prescription-confirm"
          >
            {submitting ? "CreatingΓÇª" : "Create secured prescription"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
