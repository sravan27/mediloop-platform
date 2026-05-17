import { useState } from "react";
import { CreditCard, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { OrderPaymentInfo } from "../api/prescriptionOrdersApi.ts";
import { requestPrescriptionOrderPayment } from "../api/prescriptionOrdersApi.ts";
import {
  derivePaymentUx,
  openCheckoutSession,
} from "../lib/paymentUx.ts";
import { formatMoney } from "../lib/orderStatusCopy.ts";

export function PaymentPanel({
  orderId,
  paymentInfo,
  onSessionUpdated,
}: {
  orderId: string;
  paymentInfo: OrderPaymentInfo | null;
  onSessionUpdated: () => void;
}) {
  const [busy, setBusy] = useState<"pay" | "renew" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ux = derivePaymentUx(paymentInfo);

  const handlePay = () => {
    const session = paymentInfo?.paymentSession;
    if (!session) return;
    setError(null);
    openCheckoutSession(session);
  };

  const handleRenew = async () => {
    setBusy("renew");
    setError(null);
    try {
      const session = await requestPrescriptionOrderPayment(orderId, {
        force: true,
      });
      onSessionUpdated();
      openCheckoutSession(session);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not renew payment link.");
    } finally {
      setBusy(null);
    }
  };

  if (!paymentInfo && ux.showAwaitingPreparation) {
    return (
      <Card className="border-teal-100">
        <CardContent className="pt-6 text-sm text-gray-600">
          {ux.helperText}
        </CardContent>
      </Card>
    );
  }

  if (!ux.showPayCta && !ux.showRenewCta && !ux.showAwaitingPreparation) {
    if (!ux.helperText) return null;
    return (
      <Card className="border-teal-100 bg-teal-50/40">
        <CardContent className="pt-6 text-sm text-teal-900">
          {ux.helperText}
        </CardContent>
      </Card>
    );
  }

  const order = paymentInfo?.order;
  const amountLabel = order
    ? formatMoney(order.patientDueAmount, order.currencyCode)
    : null;

  return (
    <Card className="border-teal-100 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2 text-gray-900">
          <CreditCard className="h-5 w-5 text-teal-600" />
          Pharmacy payment
        </CardTitle>
        <p className="text-sm text-gray-600">
          Prescription prepared by your pharmacy. This is not a marketplace
          purchase.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {amountLabel ? (
          <p className="text-2xl font-semibold text-gray-900">{amountLabel}</p>
        ) : null}
        {ux.showAwaitingPreparation ? (
          <p className="text-sm text-gray-600">{ux.helperText}</p>
        ) : null}
        {ux.helperText && !ux.showAwaitingPreparation ? (
          <p className="text-sm text-gray-600">{ux.helperText}</p>
        ) : null}
        {error ? (
          <p className="text-sm text-red-600" role="alert">{error}</p>
        ) : null}
        <div className="flex flex-col sm:flex-row gap-3">
          {ux.showPayCta ? (
            <Button
              className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700"
              onClick={handlePay}
              disabled={busy != null}
            >
              {ux.payLabel}
            </Button>
          ) : null}
          {ux.showRenewCta ? (
            <Button
              variant="outline"
              onClick={() => void handleRenew()}
              disabled={busy != null}
            >
              {busy === "renew" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {ux.renewLabel}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
