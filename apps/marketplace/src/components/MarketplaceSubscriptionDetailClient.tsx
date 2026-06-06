"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
} from "@mediloop/ui";

type SubscriptionItem = {
  id: string;
  listingId: string;
  quantity: number;
  displayName: string;
  lastUnitPriceAmount: number | null;
  currency: string;
};

type PaymentMethodOption = {
  id: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  isDefault: boolean;
};

type SubscriptionPaymentMethod = {
  id: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
} | null;

export type SubscriptionDetail = {
  id: string;
  status: string;
  frequency: string;
  intervalCount: number;
  nextRunAt: string;
  paymentMode: string;
  offSessionBillingEnabled: boolean;
  defaultPaymentMethod: SubscriptionPaymentMethod;
  offSessionBillingConsentedAt: string | null;
  offSessionBillingConsentVersion: string | null;
  items: SubscriptionItem[];
};

function paymentModeLabel(mode: string, enabled: boolean): string {
  if (mode === "automatic_billing_authorized" || enabled) {
    return "Automatic billing authorized";
  }
  return "Manual checkout";
}

function formatCard(pm: { brand: string | null; last4: string | null }): string {
  const brand = pm.brand ? pm.brand.charAt(0).toUpperCase() + pm.brand.slice(1) : "Card";
  return `${brand} **** ${pm.last4 ?? "????"}`;
}

export function MarketplaceSubscriptionDetailClient({
  subscription: initial,
}: {
  subscription: SubscriptionDetail;
}) {
  const router = useRouter();
  const [subscription, setSubscription] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodOption[]>([]);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentPreview, setConsentPreview] = useState<{ version: string; text: string } | null>(
    null,
  );

  useEffect(() => {
    void (async () => {
      try {
        const [pmRes, consentRes] = await Promise.all([
          fetch("/api/marketplace/payment-methods", { cache: "no-store" }),
          fetch(
            `/api/marketplace/subscriptions/${encodeURIComponent(subscription.id)}/billing-consent-preview`,
            { cache: "no-store" },
          ),
        ]);
        const pmData = (await pmRes.json().catch(() => ({}))) as {
          paymentMethods?: PaymentMethodOption[];
        };
        const consentData = (await consentRes.json().catch(() => ({}))) as {
          version?: string;
          text?: string;
        };
        const methods = pmData.paymentMethods ?? [];
        setPaymentMethods(methods);
        const defaultPm = methods.find((m) => m.isDefault) ?? methods[0];
        if (defaultPm) setSelectedPaymentMethodId(defaultPm.id);
        if (consentData.version && consentData.text) {
          setConsentPreview({ version: consentData.version, text: consentData.text });
        }
      } catch {
        setPaymentMethods([]);
      }
    })();
  }, [subscription.id]);

  async function callAction(action: string) {
    setLoading(action);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/marketplace/subscriptions/${encodeURIComponent(subscription.id)}/${action}`,
        { method: "POST" },
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Action failed");
        return;
      }
      if (action === "run-now" && data.subscription) {
        setSubscription(data.subscription as SubscriptionDetail);
        setMessage("Items were added to your cart. Complete checkout when ready.");
        router.refresh();
        return;
      }
      setSubscription(data as SubscriptionDetail);
      setMessage(`${action.replace(/-/g, " ")} successful`);
      router.refresh();
    } catch {
      setError("Action failed");
    } finally {
      setLoading(null);
    }
  }

  async function enableAutoBilling() {
    if (!selectedPaymentMethodId || !consentAccepted || !consentPreview) {
      setError("Select a payment method and accept the consent to continue.");
      return;
    }
    setLoading("enable-auto-billing");
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/marketplace/subscriptions/${encodeURIComponent(subscription.id)}/enable-auto-billing`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentMethodId: selectedPaymentMethodId,
            consentAccepted: true,
            consentVersion: consentPreview.version,
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not enable automatic billing");
        return;
      }
      setSubscription(data as SubscriptionDetail);
      setConsentAccepted(false);
      setMessage(
        "Automatic billing is authorized. Future subscription cycles may be charged automatically when automatic billing is activated.",
      );
      router.refresh();
    } catch {
      setError("Could not enable automatic billing");
    } finally {
      setLoading(null);
    }
  }

  const isTerminal = subscription.status === "cancelled";
  const billingAuthorized = subscription.offSessionBillingEnabled ||
    subscription.paymentMode === "automatic_billing_authorized";

  return (
    <div className="space-y-6" data-testid="marketplace-subscription-detail">
      <Card>
        <CardContent className="pt-6 text-sm">
          <dl className="space-y-3">
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Status</dt>
              <dd className="font-medium capitalize text-gray-900">{subscription.status}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Frequency</dt>
              <dd className="text-gray-900 capitalize">
                Every {subscription.intervalCount} {subscription.frequency.replace("ly", "")}
                {subscription.intervalCount > 1 ? "s" : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Next run</dt>
              <dd className="text-gray-900">
                {new Date(subscription.nextRunAt).toLocaleString()}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">Payment</dt>
              <dd className="text-gray-900">
                {paymentModeLabel(subscription.paymentMode, subscription.offSessionBillingEnabled)}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {!isTerminal ? (
        <Card data-testid="subscription-automatic-billing">
          <CardContent className="space-y-4 pt-6 text-sm">
            <h2 className="font-medium text-gray-900">Automatic billing</h2>
            {billingAuthorized ? (
              <>
                <p className="text-gray-600">
                  You have authorized automatic billing. For now, subscription runs still create
                  carts until automatic charging is enabled in the next release.
                </p>
                {subscription.defaultPaymentMethod ? (
                  <p className="text-gray-700">
                    Selected payment method:{" "}
                    <span className="font-medium">
                      {formatCard(subscription.defaultPaymentMethod)}
                    </span>
                  </p>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => callAction("disable-auto-billing")}
                  disabled={loading != null}
                >
                  {loading === "disable-auto-billing" ? "Disabling…" : "Disable automatic billing"}
                </Button>
              </>
            ) : (
              <>
                <p className="text-gray-600">
                  Authorize a saved payment method for future automatic subscription billing. No
                  charges occur until automatic billing is activated in a later release.
                </p>
                {paymentMethods.length === 0 ? (
                  <p className="text-gray-600">
                    <Link href="/account/payment-methods" className="text-blue-600 underline">
                      Add a payment method
                    </Link>{" "}
                    before enabling automatic billing.
                  </p>
                ) : (
                  <label className="block">
                    <span className="text-gray-700">Payment method</span>
                    <select
                      className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                      value={selectedPaymentMethodId}
                      onChange={(e) => setSelectedPaymentMethodId(e.target.value)}
                      disabled={loading != null}
                    >
                      {paymentMethods.map((pm) => (
                        <option key={pm.id} value={pm.id}>
                          {formatCard(pm)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {consentPreview ? (
                  <label className="flex items-start gap-2 text-gray-700">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      disabled={loading != null || paymentMethods.length === 0}
                    />
                    <span>{consentPreview.text}</span>
                  </label>
                ) : null}
                <Button
                  type="button"
                  onClick={() => void enableAutoBilling()}
                  disabled={
                    loading != null ||
                    paymentMethods.length === 0 ||
                    !consentAccepted ||
                    !selectedPaymentMethodId
                  }
                >
                  {loading === "enable-auto-billing" ? "Enabling…" : "Enable automatic billing"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          <h2 className="font-medium text-gray-900">Items</h2>
          <ul className="mt-3 divide-y divide-gray-100 text-sm">
            {subscription.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-gray-900">{item.displayName}</p>
                  <p className="text-gray-600">Qty {item.quantity}</p>
                </div>
                {item.lastUnitPriceAmount != null ? (
                  <p className="text-gray-700">
                    €{(item.lastUnitPriceAmount / 100).toFixed(2)}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {message ? (
        <Alert variant="success">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!isTerminal ? (
        <div className="flex flex-wrap gap-3">
          {subscription.status === "active" ? (
            <>
              <Button
                type="button"
                onClick={() => callAction("run-now")}
                disabled={loading != null}
              >
                {loading === "run-now" ? "Running…" : "Run now (add to cart)"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => callAction("pause")}
                disabled={loading != null}
              >
                Pause
              </Button>
            </>
          ) : null}
          {subscription.status === "paused" ? (
            <Button
              type="button"
              onClick={() => callAction("resume")}
              disabled={loading != null}
            >
              Resume
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="text-red-600"
            onClick={() => callAction("cancel")}
            disabled={loading != null}
          >
            Cancel subscription
          </Button>
        </div>
      ) : null}

      <Button variant="link" asChild className="h-auto p-0 text-sm">
        <Link href="/account/subscriptions">Back to subscriptions</Link>
      </Button>
    </div>
  );
}
