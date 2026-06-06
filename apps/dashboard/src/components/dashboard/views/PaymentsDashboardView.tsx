import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  ExternalLink,
  Gift,
  Loader2,
  Settings2,
  ShoppingBag,
  Star,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/hooks/auth/useAuth";
import { useCurrency } from "@/contexts/CurrencyContext";
import { useLoyaltyStatus } from "@/hooks/loyalty/useLoyaltyStatus";
import { LoyaltyWalletCard } from "@/components/loyalty/wallet/LoyaltyWalletCard";
import { PointConversion } from "@/components/loyalty/wallet/PointConversion";
import {
  LOYALTY_POINTS_PER_EUR,
  totalSpendableEuros,
} from "@/components/loyalty/wallet/loyaltyWalletConstants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AddPaymentMethodCard,
  PaymentMethodWalletCard,
} from "@/components/payments/PaymentMethodWalletCard";
import { usePatientPaymentMethods } from "@/components/payments/usePatientPaymentMethods";
import { PaymentMethodRemoveDialog } from "@/components/payments/PaymentMethodRemoveDialog";
import { mergeWalletTransactions } from "@/components/payments/walletTransactions";
import type { PatientPaymentMethod } from "@/services/paymentMethodsApi";
import {
  WalletTransactionsTable,
  WalletTransactionsTableCaption,
} from "@/components/payments/WalletTransactionsTable";
import { NationalReimbursementsSection } from "@/components/payments/NationalReimbursementsSection";
import { listPatientMarketplaceOrders } from "@/services/marketplaceOrdersApi";
import { listPatientPrescriptionOrders } from "@/services/prescriptionOrdersApi";
import { cn } from "@/lib/utils";

type TransactionFilter = "all" | "paid" | "pending";

function formatMoney(
  amount: number,
  currencyCode: string,
  format: (n: number) => string,
) {
  if (currencyCode === "EUR") return format(amount);
  return `${currencyCode} ${amount.toFixed(2)}`;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function buildWeeklyChart(
  transactions: ReturnType<typeof mergeWalletTransactions>,
) {
  const now = new Date();
  const monthStart = startOfMonth(now);
  const buckets: { label: string; spent: number }[] = [];

  for (let w = 0; w < 4; w += 1) {
    const from = new Date(monthStart);
    from.setDate(from.getDate() + w * 7);
    const to = new Date(from);
    to.setDate(to.getDate() + 6);

    const spent = transactions
      .filter((t) => t.kind === "expense")
      .filter((t) => {
        const d = new Date(t.date);
        return d >= from && d <= to;
      })
      .reduce((sum, t) => sum + t.amount, 0);

    buckets.push({ label: `W${w + 1}`, spent });
  }

  return buckets;
}

function SummaryStat({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "default" | "emerald" | "violet" | "amber";
}) {
  const toneClass = {
    default: "text-slate-900",
    emerald: "text-emerald-700",
    violet: "text-violet-700",
    amber: "text-amber-700",
  }[tone];

  const iconClass = {
    default: "bg-slate-100 text-slate-600",
    emerald: "bg-emerald-50 text-emerald-600",
    violet: "bg-violet-50 text-violet-600",
    amber: "bg-amber-50 text-amber-600",
  }[tone];

  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardContent className="flex items-start gap-3 p-4">
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
            iconClass,
          )}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className={cn("truncate text-xl font-semibold tabular-nums", toneClass)}>
            {value}
          </p>
          {hint ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

const PaymentsDashboardView: React.FC = () => {
  const { profile } = useAuth();
  const { formatCurrency } = useCurrency();
  const loyalty = useLoyaltyStatus();
  const navigate = useNavigate();
  const { methods, loading: cardsLoading, acting, addCard, setDefault, remove } =
    usePatientPaymentMethods();
  const [filter, setFilter] = useState<TransactionFilter>("all");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<PatientPaymentMethod | null>(null);

  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ["prescription-orders", "patient-list", "wallet"],
    queryFn: listPatientPrescriptionOrders,
  });

  const { data: marketplaceOrders = [], isLoading: marketplaceLoading } =
    useQuery({
      queryKey: ["marketplace-orders", "patient-list", "wallet"],
      queryFn: listPatientMarketplaceOrders,
      retry: false,
    });

  const transactionsLoading = ordersLoading || marketplaceLoading;

  const transactions = useMemo(
    () => mergeWalletTransactions(orders, marketplaceOrders),
    [orders, marketplaceOrders],
  );

  const now = new Date();
  const monthStart = startOfMonth(now);
  const monthLabel = now.toLocaleDateString(undefined, { month: "long" });

  const monthPaid = transactions
    .filter((t) => t.kind === "expense" && new Date(t.date) >= monthStart)
    .reduce((s, t) => s + t.amount, 0);

  const monthPending = transactions
    .filter((t) => t.kind === "pending")
    .reduce((s, t) => s + t.amount, 0);

  const lastPayment = transactions.find((t) => t.kind === "expense");
  const chartData = useMemo(() => buildWeeklyChart(transactions), [transactions]);

  const filteredTransactions = transactions.filter((t) => {
    if (filter === "paid") return t.kind === "expense";
    if (filter === "pending") return t.kind === "pending";
    return true;
  });

  const defaultMethod = methods.find((m) => m.isDefault) ?? methods[0];
  const selectedMethod =
    methods.find((m) => m.id === selectedCardId) ?? defaultMethod ?? null;
  const holderName = profile?.full_name ?? "CARDHOLDER";
  const rewardsSpendable = totalSpendableEuros(
    loyalty.walletBalance,
    loyalty.availablePoints,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      {/* Page header — clear hierarchy (Material page header pattern) */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-violet-600">
            Payments & wallet
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Your finances
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Rewards, saved cards, pharmacy co-pays, and national reimbursement
            context in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate("/referral")}
          >
            <Gift className="mr-2 h-4 w-4" />
            Loyalty program
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate("/dashboard?view=profile&profileTab=payment")}
          >
            <Settings2 className="mr-2 h-4 w-4" />
            Manage cards
          </Button>
        </div>
      </div>

      {/* KPI row — Ant Design Statistic-style summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <SummaryStat
          label="Rewards available"
          value={formatCurrency(rewardsSpendable)}
          hint={`${loyalty.availablePoints.toLocaleString()} pts · ${formatCurrency(loyalty.walletBalance)} wallet`}
          icon={Wallet}
          tone="emerald"
        />
        <SummaryStat
          label={`Paid · ${monthLabel}`}
          value={formatCurrency(monthPaid)}
          hint={selectedMethod?.last4 ? `Card •••• ${selectedMethod.last4}` : undefined}
          icon={ArrowDownLeft}
          tone="violet"
        />
        <SummaryStat
          label="Pending"
          value={formatCurrency(monthPending)}
          hint="Awaiting payment"
          icon={ArrowUpRight}
          tone="amber"
        />
        <SummaryStat
          label="Saved cards"
          value={String(methods.length)}
          hint={methods.length === 0 ? "Add a card to pay faster" : "Tap a card to set default"}
          icon={CreditCard}
        />
      </div>

      {/* Wallet carousel — horizontal snap scroll, equal card heights */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-slate-900">
            Rewards & payment methods
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-violet-600 hover:text-violet-800"
            onClick={() => void addCard("payments")}
            disabled={acting}
          >
            + Add card
          </Button>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <LoyaltyWalletCard
            loyalty={loyalty}
            compact
            formatCurrency={formatCurrency}
          />
          {cardsLoading ? (
            <div className="flex h-[172px] w-[272px] shrink-0 snap-start items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          ) : (
            <>
              <AddPaymentMethodCard
                onClick={() => void addCard("payments")}
                disabled={acting}
              />
              {methods.map((method) => (
                <PaymentMethodWalletCard
                  key={method.id}
                  method={method}
                  holderFallback={holderName}
                  compact
                  selected={selectedMethod?.id === method.id}
                  onClick={() => {
                    setSelectedCardId(method.id);
                    if (!method.isDefault) void setDefault(method.id);
                  }}
                />
              ))}
            </>
          )}
        </div>
        {selectedMethod && methods.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2">
            <p className="mr-auto text-xs text-muted-foreground">
              {selectedMethod.nickname?.trim() ||
                `Card •••• ${selectedMethod.last4 ?? "????"}`}
            </p>
            {methods.length > 1 && !selectedMethod.isDefault ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={acting}
                onClick={() => void setDefault(selectedMethod.id)}
              >
                <Star className="mr-1.5 h-3.5 w-3.5" />
                Set as default
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-slate-600 hover:text-destructive"
              disabled={acting}
              onClick={() => setRemoveTarget(selectedMethod)}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Remove
            </Button>
          </div>
        ) : null}
      </section>

      <PaymentMethodRemoveDialog
        target={removeTarget}
        acting={acting}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        onConfirm={async () => {
          if (!removeTarget) return;
          await remove(removeTarget.id);
          setRemoveTarget(null);
          setSelectedCardId(null);
        }}
      />

      {/* Recent transactions — full-width section (same rhythm as sections above) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-slate-900">
            Recent transactions
          </h2>
          <Tabs
            value={filter}
            onValueChange={(v) => setFilter(v as TransactionFilter)}
          >
            <TabsList className="h-8 bg-slate-100">
              <TabsTrigger value="all" className="px-3 text-xs">
                All
              </TabsTrigger>
              <TabsTrigger value="paid" className="px-3 text-xs">
                Paid
              </TabsTrigger>
              <TabsTrigger value="pending" className="px-3 text-xs">
                Pending
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <Card className="border-slate-200/80 shadow-sm">
          <CardContent className="p-0">
            {transactionsLoading ? (
              <div className="flex items-center gap-2 p-6 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading transactions…
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="p-10 text-center">
                <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm font-medium text-slate-800">
                  No transactions yet
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pharmacy co-pays and marketplace purchases will appear here.
                </p>
              </div>
            ) : (
              <>
                <WalletTransactionsTable
                  transactions={filteredTransactions.slice(0, 12)}
                  formatMoney={(amount, currencyCode) =>
                    formatMoney(amount, currencyCode, formatCurrency)
                  }
                />
                <WalletTransactionsTableCaption />
              </>
            )}
          </CardContent>
        </Card>

        {filteredTransactions.length > 0 ? (
          <div className="text-center">
            <Button
              type="button"
              variant="link"
              className="text-violet-600"
              onClick={() =>
                navigate("/dashboard?view=orders&ordersTab=payments")
              }
            >
              View full payment history
            </Button>
          </div>
        ) : null}
      </section>

      <NationalReimbursementsSection
        monthCopayTotal={monthPaid}
        formatCurrency={formatCurrency}
        monthLabel={monthLabel}
      />

      {/* Spending & rewards — horizontal card row (matches 4-col stats grid) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-slate-900">
            Spending & rewards
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-emerald-700 hover:text-emerald-900"
            onClick={() => navigate("/referral")}
          >
            Loyalty program
            <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-4">
          <Card className="border-slate-200/80 shadow-sm lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Spending · {monthLabel}
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4">
              <div className="h-[140px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 4, right: 4, left: -12, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="walletSpend" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#64748b", fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={36}
                      tick={{ fill: "#64748b", fontSize: 10 }}
                      tickFormatter={(v) => `€${v}`}
                    />
                    <Tooltip
                      formatter={(value: number) => [
                        formatCurrency(value),
                        "Spent",
                      ]}
                      contentStyle={{
                        borderRadius: 8,
                        border: "1px solid #e2e8f0",
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="spent"
                      stroke="#7c3aed"
                      strokeWidth={2}
                      fill="url(#walletSpend)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="flex h-full flex-col justify-center p-4">
              <p className="text-xs font-medium text-muted-foreground">
                Last payment
              </p>
              {lastPayment ? (
                <>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                    {formatMoney(
                      lastPayment.amount,
                      lastPayment.currencyCode,
                      formatCurrency,
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {new Date(lastPayment.date).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  No payments recorded yet.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="flex h-full flex-col justify-center p-4">
              <p className="text-xs font-medium text-muted-foreground">
                Convert rewards
              </p>
              {loyalty.availablePoints > 0 ? (
                <div className="mt-2">
                  <p className="mb-2 text-xs text-muted-foreground">
                    {loyalty.availablePoints.toLocaleString()} pts available ·{" "}
                    {LOYALTY_POINTS_PER_EUR} pts = €1
                  </p>
                  <PointConversion
                    compact
                    idPrefix="payments-wallet-row"
                    onConverted={loyalty.refetch}
                  />
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  Earn points in the loyalty program, then convert them to wallet
                  credit here.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
};

export default PaymentsDashboardView;
