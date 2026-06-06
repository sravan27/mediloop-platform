import React, { useEffect, useState } from "react";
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
import type { PatientPaymentMethod } from "@/services/paymentMethodsApi";
import { CardThemeIconToggle } from "./CardThemeIconToggle";
import { brandLabel, cardDisplayLabel, maskedPan } from "./paymentMethodDisplay";

type PaymentMethodUpdateDialogProps = {
  target: PatientPaymentMethod | null;
  acting?: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (
    id: string,
    input: { nickname: string | null; cardTheme: "dark" | "light" },
  ) => void | Promise<void>;
};

export function PaymentMethodUpdateDialog({
  target,
  acting = false,
  onOpenChange,
  onSave,
}: PaymentMethodUpdateDialogProps) {
  const [nickname, setNickname] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    if (!target) return;
    setNickname(target.nickname ?? "");
    setTheme(target.cardTheme === "light" ? "light" : "dark");
  }, [target]);

  const handleSave = async () => {
    if (!target) return;
    await onSave(target.id, {
      nickname: nickname.trim() || null,
      cardTheme: theme,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={target != null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Update card</DialogTitle>
          <DialogDescription>
            {target ? (
              <>
                {brandLabel(target.brand)} {maskedPan(target.last4)} — choose a display
                name and wallet card theme.
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        {target ? (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="payment-method-nickname">Card nickname</Label>
              <Input
                id="payment-method-nickname"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={cardDisplayLabel(target)}
                maxLength={64}
                disabled={acting}
              />
              <p className="text-xs text-muted-foreground">
                e.g. Personal Card, Business Card
              </p>
            </div>
            <div className="space-y-2">
              <Label>Card theme</Label>
              <div className="flex items-center gap-3">
                <CardThemeIconToggle
                  value={theme}
                  onChange={setTheme}
                  disabled={acting}
                />
                <span className="text-sm text-muted-foreground">
                  {theme === "dark" ? "Dark gradient" : "Light surface"}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={acting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" disabled={acting} onClick={() => void handleSave()}>
            {acting ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
