"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CreditCard, Loader2, Star, Trash2 } from "lucide-react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Button, Card, CardContent } from "@mediloop/ui";

export type MarketplacePaymentMethod = {
  id: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  isDefault: boolean;
  status: string;
  createdAt: string;
};

function brandLabel(brand: string | null): string {
  if (!brand) return "Card";
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

function formatMasked(last4: string | null): string {
  return `**** **** **** ${last4?.trim() || "????"}`;
}

async function fetchPaymentMethods(): Promise<MarketplacePaymentMethod[]> {
  const res = await fetch("/api/marketplace/payment-methods", { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as {
    paymentMethods?: MarketplacePaymentMethod[];
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? "Could not load payment methods");
  return data.paymentMethods ?? [];
}

function AddCardForm({
  clientSecret,
  onComplete,
  onCancel,
}: {
  clientSecret: string;
  onComplete: () => Promise<void>;
  onCancel: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!stripe || !elements) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await stripe.confirmSetup({
        elements,
        redirect: "if_required",
      });
      if (result.error) {
        throw new Error(result.error.message ?? "Card setup failed");
      }
      const setupIntentId = result.setupIntent?.id;
      if (!setupIntentId) throw new Error("Missing setup intent id");

      const confirmRes = await fetch("/api/marketplace/payment-methods/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupIntentId }),
      });
      const confirmData = (await confirmRes.json().catch(() => ({}))) as { error?: string };
      if (!confirmRes.ok) {
        throw new Error(confirmData.error ?? "Could not save payment method");
      }
      await onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save card");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="mt-6 border-dashed">
      <CardContent className="space-y-4 pt-6">
        <p className="text-sm text-gray-600">
          Card details are collected securely by Stripe. Mediloop never stores your full card number.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <PaymentElement />
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!stripe || submitting}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save card
            </Button>
            <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function MarketplacePaymentMethodsManager() {
  const [methods, setMethods] = useState<MarketplacePaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? "";
  const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setMethods(await fetchPaymentMethods());
    } catch {
      setMethods([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const startAddCard = async () => {
    setActing(true);
    try {
      const res = await fetch("/api/marketplace/payment-methods/setup-intent", {
        method: "POST",
      });
      const data = (await res.json().catch(() => ({}))) as {
        clientSecret?: string;
        error?: string;
      };
      if (!res.ok || !data.clientSecret) {
        throw new Error(data.error ?? "Could not start card setup");
      }
      setClientSecret(data.clientSecret);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not start card setup");
    } finally {
      setActing(false);
    }
  };

  const setDefault = async (paymentMethodId: string) => {
    setActing(true);
    try {
      const res = await fetch(
        `/api/marketplace/payment-methods/${encodeURIComponent(paymentMethodId)}/default`,
        { method: "POST" },
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Could not update default card");
      }
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not update default card");
    } finally {
      setActing(false);
    }
  };

  const removeMethod = async (paymentMethodId: string) => {
    setActing(true);
    try {
      const res = await fetch(
        `/api/marketplace/payment-methods/${encodeURIComponent(paymentMethodId)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Could not remove card");
      }
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not remove card");
    } finally {
      setActing(false);
    }
  };

  return (
    <div data-testid="marketplace-payment-methods">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Payment methods</h1>
          <p className="mt-2 text-sm text-gray-600">
            Save cards for faster marketplace checkout later. No automatic charges in this release.
          </p>
        </div>
        <Button variant="link" asChild className="h-auto p-0 text-sm">
          <Link href="/account">Back to account</Link>
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <Button onClick={() => void startAddCard()} disabled={acting || Boolean(clientSecret)}>
          Add payment method
        </Button>
      </div>

      {clientSecret && stripePromise ? (
        <Elements stripe={stripePromise} options={{ clientSecret }}>
          <AddCardForm
            clientSecret={clientSecret}
            onComplete={async () => {
              setClientSecret(null);
              await load();
            }}
            onCancel={() => setClientSecret(null)}
          />
        </Elements>
      ) : clientSecret ? (
        <p className="mt-4 text-sm text-amber-700">
          Stripe publishable key is not configured. Set `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
        </p>
      ) : null}

      {loading ? (
        <p className="mt-8 text-sm text-gray-500">Loading saved cards…</p>
      ) : methods.length === 0 ? (
        <Card className="mt-8 border-dashed">
          <CardContent className="pt-6 text-sm text-gray-600">
            No saved payment methods yet.
          </CardContent>
        </Card>
      ) : (
        <ul className="mt-8 space-y-3">
          {methods.map((method) => (
            <li key={method.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6 text-sm">
                  <div className="flex items-start gap-3">
                    <CreditCard className="mt-0.5 h-5 w-5 text-gray-500" aria-hidden />
                    <div>
                      <p className="font-medium text-gray-900">
                        {brandLabel(method.brand)} {formatMasked(method.last4)}
                      </p>
                      <p className="text-gray-600">
                        Expires {method.expMonth ?? "??"}/{method.expYear ?? "????"}
                        {method.isDefault ? " · Default" : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!method.isDefault ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={acting}
                        onClick={() => void setDefault(method.id)}
                      >
                        <Star className="mr-1 h-3.5 w-3.5" />
                        Set default
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={acting}
                      onClick={() => void removeMethod(method.id)}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
