import React, { useState } from "react";
import { Loader2, Pencil, Plus, ShieldCheck, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/auth/useAuth";
import { CardBrandLogo } from "@/components/payments/CardBrandLogo";
import { PaymentMethodRemoveDialog } from "@/components/payments/PaymentMethodRemoveDialog";
import { PaymentMethodUpdateDialog } from "@/components/payments/PaymentMethodUpdateDialog";
import { PaymentMethodWalletCard } from "@/components/payments/PaymentMethodWalletCard";
import {
  brandLabel,
  cardDisplayLabel,
  formatExpiry,
  maskedPan,
} from "@/components/payments/paymentMethodDisplay";
import { usePatientPaymentMethods } from "@/components/payments/usePatientPaymentMethods";
import type { PatientPaymentMethod } from "@/services/paymentMethodsApi";

function PaymentMethodListRow({
  method,
  acting,
  showDefaultAction,
  onSetDefault,
  onUpdateRequest,
  onRemoveRequest,
}: {
  method: PatientPaymentMethod;
  acting: boolean;
  showDefaultAction: boolean;
  onSetDefault: (id: string) => void;
  onUpdateRequest: (method: PatientPaymentMethod) => void;
  onRemoveRequest: (method: PatientPaymentMethod) => void;
}) {
  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex min-w-0 items-start gap-3">
          <CardBrandLogo brand={method.brand} variant="dark" className="mt-0.5" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium text-slate-900">{cardDisplayLabel(method)}</p>
              {method.isDefault ? (
                <Badge variant="secondary" className="text-xs">
                  Default
                </Badge>
              ) : null}
            </div>
            <p className="mt-0.5 font-mono text-sm tracking-wide text-slate-700">
              {maskedPan(method.last4)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {brandLabel(method.brand)} · Expires{" "}
              {formatExpiry(method.expMonth, method.expYear)}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {showDefaultAction && !method.isDefault ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={acting}
              onClick={() => onSetDefault(method.id)}
            >
              <Star className="mr-1 h-3.5 w-3.5" />
              Set as default
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={acting}
            onClick={() => onUpdateRequest(method)}
          >
            <Pencil className="mr-1 h-3.5 w-3.5" />
            Update
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-slate-600 hover:text-destructive"
            disabled={acting}
            onClick={() => onRemoveRequest(method)}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" />
            Remove
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

const PaymentMethodsSettings: React.FC = () => {
  const { profile } = useAuth();
  const { methods, loading, acting, addCard, setDefault, remove, updatePreferences } =
    usePatientPaymentMethods();
  const [removeTarget, setRemoveTarget] = useState<PatientPaymentMethod | null>(
    null,
  );
  const [updateTarget, setUpdateTarget] = useState<PatientPaymentMethod | null>(
    null,
  );

  const holderName = profile?.full_name ?? "CARDHOLDER";
  const featured = methods.find((m) => m.isDefault) ?? methods[0];
  const showDefaultAction = methods.length > 1;

  const confirmRemove = async () => {
    if (!removeTarget) return;
    await remove(removeTarget.id);
    setRemoveTarget(null);
  };

  const handleSaveUpdate = async (
    id: string,
    input: { nickname: string | null; cardTheme: "dark" | "light" },
  ) => {
    await updatePreferences(id, input);
    setUpdateTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden />
        <p>
          Cards are stored securely by Stripe. Mediloop only keeps the last four digits
          and expiry for display — never your full card number or security code.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading payment methods…
        </div>
      ) : methods.length === 0 ? (
        <Card className="border-dashed border-violet-200 bg-violet-50/30">
          <CardContent className="py-10 text-center">
            <p className="text-sm font-medium text-slate-900">No saved cards yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Add a card to pay co-pays and delivery fees faster.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {featured ? (
            <div className="flex justify-center sm:justify-start">
              <PaymentMethodWalletCard
                method={featured}
                holderFallback={holderName}
              />
            </div>
          ) : null}
          <ul className="space-y-3">
            {methods.map((m) => (
              <li key={m.id}>
                <PaymentMethodListRow
                  method={m}
                  acting={acting}
                  showDefaultAction={showDefaultAction}
                  onSetDefault={(id) => void setDefault(id)}
                  onUpdateRequest={setUpdateTarget}
                  onRemoveRequest={setRemoveTarget}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="space-y-2">
        <Button type="button" onClick={() => void addCard()} disabled={acting}>
          {acting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Please wait…
            </>
          ) : (
            <>
              <Plus className="mr-2 h-4 w-4" />
              Add card
            </>
          )}
        </Button>
        <p className="text-xs text-muted-foreground">
          You&apos;ll be redirected to Stripe to enter card details securely. No charge is
          made when saving a card.
        </p>
      </div>

      <PaymentMethodUpdateDialog
        target={updateTarget}
        acting={acting}
        onOpenChange={(open) => {
          if (!open) setUpdateTarget(null);
        }}
        onSave={handleSaveUpdate}
      />

      <PaymentMethodRemoveDialog
        target={removeTarget}
        acting={acting}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        onConfirm={confirmRemove}
      />
    </div>
  );
};

export default PaymentMethodsSettings;
