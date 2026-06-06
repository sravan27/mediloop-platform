import React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { PatientPaymentMethod } from "@/services/paymentMethodsApi";
import { brandLabel } from "./paymentMethodDisplay";

type PaymentMethodRemoveDialogProps = {
  target: PatientPaymentMethod | null;
  acting?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void | Promise<void>;
};

export function PaymentMethodRemoveDialog({
  target,
  acting = false,
  onOpenChange,
  onConfirm,
}: PaymentMethodRemoveDialogProps) {
  return (
    <AlertDialog open={target != null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove this card?</AlertDialogTitle>
          <AlertDialogDescription>
            {target ? (
              <>
                {target.nickname ? (
                  <>
                    <span className="font-medium text-slate-800">{target.nickname}</span>
                    {" · "}
                  </>
                ) : null}
                {brandLabel(target.brand)} ending in{" "}
                <span className="font-mono">{target.last4 ?? "????"}</span> will be
                removed from your account. You can add it again anytime.
                {target.isDefault ? (
                  <>
                    {" "}
                    This is your default card — choose another default after removal if
                    you still have cards saved.
                  </>
                ) : null}
              </>
            ) : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={acting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={acting}
            onClick={(e) => {
              e.preventDefault();
              void onConfirm();
            }}
          >
            {acting ? "Removing…" : "Remove card"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
