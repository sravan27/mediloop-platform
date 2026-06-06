import React from "react";
import { useNavigate } from "react-router-dom";
import { Building2, ExternalLink, HeartHandshake, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type NationalReimbursementsSectionProps = {
  /** Sum of patient co-pays paid this calendar month (Rail A — informational context). */
  monthCopayTotal?: number;
  formatCurrency: (amount: number) => string;
  monthLabel: string;
};

/**
 * Patient-facing Rail B placeholder — CNS / mutuelle reimbursements are settled
 * outside the Mediloop wallet. Live claim status arrives with national adapter work.
 */
export function NationalReimbursementsSection({
  monthCopayTotal = 0,
  formatCurrency,
  monthLabel,
}: NationalReimbursementsSectionProps) {
  const navigate = useNavigate();

  return (
    <section className="space-y-3" data-testid="national-reimbursements-section">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-slate-900">
            National reimbursements
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            CNS and mutuelle settlements are separate from your Mediloop wallet and
            card payments.
          </p>
        </div>
        <Badge variant="secondary" className="shrink-0 font-normal">
          Informational · LU
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card className="border-sky-200/80 bg-sky-50/30 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                <ShieldCheck className="h-4 w-4" aria-hidden />
              </div>
              <CardTitle className="text-sm font-medium">CNS (social security)</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Statutory pharmacy reimbursement is processed by the{" "}
              <span className="font-medium text-slate-800">Caisse nationale de santé</span>.
              Mediloop shows co-pays you pay today; CNS settlement follows national rules.
            </p>
            <p className="rounded-lg border border-dashed border-sky-200 bg-white/60 px-3 py-2 text-xs text-muted-foreground">
              Claim tracking and live reimbursement status will appear here when the
              Luxembourg CNS adapter is enabled platform-wide.
            </p>
          </CardContent>
        </Card>

        <Card className="border-rose-200/80 bg-rose-50/30 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
                <HeartHandshake className="h-4 w-4" aria-hidden />
              </div>
              <CardTitle className="text-sm font-medium">Mutuelle (complementary)</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Optional top-up coverage from your complementary insurer. Mutuelle
              reimbursements are also settled outside Stripe and the rewards wallet.
            </p>
            <p className="rounded-lg border border-dashed border-rose-200 bg-white/60 px-3 py-2 text-xs text-muted-foreground">
              Mutuelle claim status is not connected yet. You will be able to link
              coverage details from your profile in a future release.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Building2 className="h-4 w-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                {monthCopayTotal > 0
                  ? `${formatCurrency(monthCopayTotal)} in pharmacy co-pays · ${monthLabel}`
                  : `Pharmacy co-pays · ${monthLabel}`}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {monthCopayTotal > 0
                  ? "Amounts you paid via Mediloop. Estimated CNS/mutuelle reimbursement is not shown until national billing is live."
                  : "When you pay pharmacy co-pays, they will appear in Recent transactions. Reimbursement estimates will follow."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() =>
              navigate("/dashboard?view=profile&profileTab=personal")
            }
          >
            CNS card in profile
            <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}
