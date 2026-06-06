import React, { useEffect, useState } from "react";
import { Loader2, Plus, ShieldCheck, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/auth/useAuth";
import { CardBrandLogo } from "@/components/payments/CardBrandLogo";
import { CardThemeIconToggle } from "@/components/payments/CardThemeIconToggle";
import { PaymentMethodRemoveDialog } from "@/components/payments/PaymentMethodRemoveDialog";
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
  onRemoveRequest,
  onSavePreferences,
}: {
  method: PatientPaymentMethod;
  acting: boolean;
  showDefaultAction: boolean;
  onSetDefault: (id: string) => void;
  onRemoveRequest: (method: PatientPaymentMethod) => void;
  onSavePreferences: (
    id: string,
    input: { nickname?: string | null; cardTheme?: "dark" | "light" },
  ) => void | Promise<void>;
}) {
  const [nickname, setNickname] = useState(method.nickname ?? "");
  const [theme, setTheme] = useState<"dark" | "light">(
    method.cardTheme === "light" ? "light" : "dark",
  );

  useEffect(() => {
    setNickname(method.nickname ?? "");
    setTheme(method.cardTheme === "light" ? "light" : "dark");
  }, [method.id, method.nickname, method.cardTheme]);

  const savedTheme = method.cardTheme === "light" ? "light" : "dark";
  const dirty =
    nickname.trim() !== (method.nickname?.trim() ?? "") || theme !== savedTheme;

  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex min-w-0 flex-1 items-start gap-3 sm:min-w-[240px]">
            <CardBrandLogo brand={method.brand} variant="dark" className="mt-1 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder={cardDisplayLabel(method)}
                  maxLength={64}
                  disabled={acting}
                  aria-label="Card nickname"
                  className="h-8 max-w-[220px] border-slate-200 bg-white text-sm font-medium"
                />
                {method.isDefault ? (
                  <Badge variant="secondary" className="text-xs">
                    Default
                  </Badge>
                ) : null}
              </div>
              <p className="font-mono text-sm tracking-wide text-slate-700">
                {maskedPan(method.last4)}
              </p>
              <p className="text-xs text-muted-foreground">
                {brandLabel(method.brand)} · Expires{" "}
                {formatExpiry(method.expMonth, method.expYear)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <CardThemeIconToggle
              value={theme}
              onChange={setTheme}
              disabled={acting}
            />
            {showDefaultAction && !method.isDefault ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={acting}
                onClick={() => onSetDefault(method.id)}
              >
                <Star className="mr-1 h-3.5 w-3.5" />
                Set default
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={acting || !dirty}
              onClick={() =>
                void onSavePreferences(method.id, {
                  nickname: nickname.trim() || null,
                  cardTheme: theme,
                })
              }
            >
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

  const holderName = profile?.full_name ?? "CARDHOLDER";
  const featured = methods.find((m) => m.isDefault) ?? methods[0];
  const showDefaultAction = methods.length > 1;

  const confirmRemove = async () => {
    if (!removeTarget) return;
    await remove(removeTarget.id);
    setRemoveTarget(null);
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
                  onRemoveRequest={setRemoveTarget}
                  onSavePreferences={(id, input) => updatePreferences(id, input)}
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
