import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import {
  createPaymentMethodSetupSessionApi,
  fetchPatientPaymentMethodsApi,
  removePaymentMethodApi,
  setDefaultPaymentMethodApi,
  syncPatientPaymentMethodsApi,
  updatePaymentMethodApi,
  type PatientPaymentMethod,
} from "@/services/paymentMethodsApi";

export function usePatientPaymentMethods() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [methods, setMethods] = useState<PatientPaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchPatientPaymentMethodsApi();
      setMethods(rows);
      queryClient.setQueryData(["patient-payment-methods"], rows);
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

  const addCard = async (returnView?: "payments" | "profile") => {
    setActing(true);
    try {
      const { url } = await createPaymentMethodSetupSessionApi(
        returnView ? { returnView } : undefined,
      );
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

  const setDefault = async (id: string) => {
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

  const remove = async (id: string) => {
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

  const updatePreferences = async (
    id: string,
    input: { nickname?: string | null; cardTheme?: "dark" | "light" },
  ) => {
    setActing(true);
    try {
      await updatePaymentMethodApi(id, input);
      await load();
      toast({ title: "Card updated" });
    } catch (e) {
      toast({
        title: "Could not update card",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setActing(false);
    }
  };

  return {
    methods,
    loading,
    acting,
    load,
    addCard,
    setDefault,
    remove,
    updatePreferences,
  };
}
