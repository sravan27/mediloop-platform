import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CreditCard, Loader2, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import {
  createPaymentMethodSetupSessionApi,
  fetchPatientPaymentMethodsApi,
  removePaymentMethodApi,
  setDefaultPaymentMethodApi,
  syncPatientPaymentMethodsApi,
  type PatientPaymentMethod,
} from "@/services/paymentMethodsApi";

function brandLabel(brand: string | null): string {
  if (!brand) return "Card";
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

function formatMasked(last4: string | null): string {
  const tail = last4?.trim() || "????";
  return `**** **** **** ${tail}`;
}

const PaymentMethodsSettings: React.FC = () => {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [methods, setMethods] = useState<PatientPaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchPatientPaymentMethodsApi();
      setMethods(rows);
    } catch (e) {
      toast({
        title: "Could not load payment methods",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
      setMethods([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const setup = searchParams.get("setup");
    const sessionId = searchParams.get("session_id")?.trim();
    if (setup !== "success" || !sessionId) return;

    let cancelled = false;
    void (async () => {
      setActing(true);
      try {
        const rows = await syncPatientPaymentMethodsApi(sessionId);
        if (cancelled) return;
        setMethods(rows);
        toast({
          title: "Card saved",
          description: "Your payment method is stored securely with Stripe.",
        });
      } catch (e) {
        if (!cancelled) {
          toast({
            title: "Could not confirm card",
            description: e instanceof Error ? e.message : "Unknown error",
            variant: "destructive",
          });
        }
      } finally {
        if (!cancelled) setActing(false);
        const next = new URLSearchParams(searchParams);
        next.delete("setup");
        next.delete("session_id");
        setSearchParams(next, { replace: true });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, setSearchParams, toast]);

  const onAddCard = async () => {
    setActing(true);
    try {
      const { url } = await createPaymentMethodSetupSessionApi();
      window.location.href = url;
    } catch (e) {
      toast({
        title: "Could not start card setup",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
      setActing(false);
    }
  };

  const onSetDefault = async (id: string) => {
    setActing(true);
    try {
      await setDefaultPaymentMethodApi(id);
      await load();
      toast({ title: "Default card updated" });
    } catch (e) {
      toast({
        title: "Could not update default card",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setActing(false);
    }
  };

  const onRemove = async (id: string) => {
    setActing(true);
    try {
      await removePaymentMethodApi(id);
      await load();
      toast({ title: "Card removed" });
    } catch (e) {
      toast({
        title: "Could not remove card",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Cards are stored securely by Stripe. Mediloop only keeps the last four
        digits and expiry for display — never your full card number or security
        code.
      </p>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading payment methods…
        </div>
      ) : methods.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No saved cards yet. Add a card to pay co-pays and delivery fees faster.
        </p>
      ) : (
        <ul className="space-y-3">
          {methods.map((m) => (
            <li
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
            >
              <div className="flex items-start gap-3">
                <CreditCard className="mt-0.5 h-5 w-5 text-slate-500" />
                <div>
                  <p className="font-medium text-slate-900">
                    {brandLabel(m.brand)} {formatMasked(m.last4)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Expires{" "}
                    {m.expMonth != null ? String(m.expMonth).padStart(2, "0") : "??"}
                    /{m.expYear ?? "????"}
                    {m.isDefault ? " · Default" : ""}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {!m.isDefault ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={acting}
                    onClick={() => void onSetDefault(m.id)}
                  >
                    <Star className="mr-1 h-3.5 w-3.5" />
                    Set default
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={acting}
                  onClick={() => void onRemove(m.id)}
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" />
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Button type="button" onClick={() => void onAddCard()} disabled={acting}>
        {acting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Please wait…
          </>
        ) : (
          "Add card"
        )}
      </Button>
    </div>
  );
};

export default PaymentMethodsSettings;
