import PayoutSetupSettings from "@/components/settings/PayoutSetupSettings";

/**
 * Shared payout setup shell for supplier and delivery partner portals.
 */
export default function ProfessionalPayoutSetupPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Payout setup</h1>
        <p className="text-sm text-muted-foreground">
          Configure Stripe Connect for private patient payments (Rail A).
        </p>
      </div>
      <PayoutSetupSettings />
    </div>
  );
}
