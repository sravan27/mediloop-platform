import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/components/ui/use-toast";
import {
  createStripeConnectOnboardingLinkApi,
  fetchStripeConnectStatusApi,
  syncStripeConnectStatusApi,
  type StripeConnectStatusResponse,
} from "@/services/stripeConnectApi";
import {
  getPayoutSetupLabel,
  payoutPrimaryActionLabel,
} from "@/lib/payoutSetupCopy";

const PayoutSetupSettings: React.FC = () => {
  const { toast } = useToast();
  const [status, setStatus] = useState<StripeConnectStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const row = await fetchStripeConnectStatusApi();
      setStatus(row);
    } catch (e) {
      toast({
        title: "Could not load payout setup",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const returnUrl = `${window.location.origin}${window.location.pathname}${window.location.search}`;

  const onStartOrContinue = async () => {
    if (!status?.connectEnabled) {
      toast({
        title: "Payout setup unavailable",
        description:
          "Stripe Connect is not enabled on this environment yet.",
      });
      return;
    }

    setBusy(true);
    try {
      const link = await createStripeConnectOnboardingLinkApi({
        returnUrl,
        refreshUrl: returnUrl,
      });
      window.location.assign(link.url);
    } catch (err) {
      toast({
        title: "Could not open Stripe setup",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const onRefresh = async () => {
    setBusy(true);
    try {
      const row = status?.connectEnabled
        ? await syncStripeConnectStatusApi()
        : await fetchStripeConnectStatusApi();
      setStatus(row);
      toast({
        title: "Status refreshed",
        description: getPayoutSetupLabel(row.account.onboardingStatus),
      });
    } catch (err) {
      toast({
        title: "Could not refresh status",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading payout setup…
      </p>
    );
  }

  const onboardingStatus = status?.account.onboardingStatus ?? "not_started";
  const statusLabel = getPayoutSetupLabel(onboardingStatus);

  return (
    <div className="space-y-6" data-testid="payout-setup-settings">
      <Alert>
        <AlertDescription>
          Set up payouts with Stripe. Mediloop does not store your bank details.
          Stripe securely collects payout and verification information for private
          patient payments (Rail A) only.
        </AlertDescription>
      </Alert>

      <div className="rounded-md border p-4 space-y-2">
        <p className="text-sm font-medium">Payout setup status</p>
        <p className="text-lg" data-testid="payout-setup-status-label">
          {statusLabel}
        </p>
        {!status?.connectEnabled ? (
          <p className="text-xs text-muted-foreground">
            Stripe Connect is disabled on this environment.
          </p>
        ) : null}
        {status?.account.lastConnectSyncAt ? (
          <p className="text-xs text-muted-foreground">
            Last synced {new Date(status.account.lastConnectSyncAt).toLocaleString()}
          </p>
        ) : null}
        {status?.account.requirementsCurrentlyDue?.length ? (
          <p className="text-xs text-muted-foreground">
            Stripe requires: {status.account.requirementsCurrentlyDue.join(", ")}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          onClick={onStartOrContinue}
          disabled={busy || !status?.connectEnabled}
        >
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <ExternalLink className="mr-2 h-4 w-4" />
          )}
          {payoutPrimaryActionLabel(onboardingStatus)}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onRefresh}
          disabled={busy}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh status
        </Button>
      </div>
    </div>
  );
};

export default PayoutSetupSettings;
