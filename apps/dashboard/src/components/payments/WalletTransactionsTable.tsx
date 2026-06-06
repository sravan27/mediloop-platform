import React from "react";
import { ExternalLink, Pill, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { WalletTransaction } from "@/components/payments/walletTransactions";
import { cn } from "@/lib/utils";

type WalletTransactionsTableProps = {
  transactions: WalletTransaction[];
  formatMoney: (amount: number, currencyCode: string) => string;
};

function SourceBadge({ source }: { source: WalletTransaction["source"] }) {
  if (source === "health") {
    return (
      <Badge
        variant="outline"
        className="whitespace-nowrap border-violet-200 bg-violet-50 text-violet-800"
      >
        <Pill className="mr-1 h-3 w-3" aria-hidden />
        Health
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="whitespace-nowrap border-sky-200 bg-sky-50 text-sky-800"
    >
      <ShoppingBag className="mr-1 h-3 w-3" aria-hidden />
      Marketplace
    </Badge>
  );
}

function TransactionLink({
  tx,
  children,
}: {
  tx: WalletTransaction;
  children: React.ReactNode;
}) {
  if (!tx.href) return <>{children}</>;
  if (tx.href.startsWith("/")) {
    return (
      <Link
        to={tx.href}
        state={{ preserveAuth: true, keepSidebar: true }}
        className="group inline-flex items-center gap-1 hover:text-violet-700"
      >
        {children}
      </Link>
    );
  }
  return (
    <a
      href={tx.href}
      target="_blank"
      rel="noopener noreferrer"
      className="group inline-flex items-center gap-1 hover:text-violet-700"
    >
      {children}
      <ExternalLink
        className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-70"
        aria-hidden
      />
    </a>
  );
}

export function WalletTransactionsTable({
  transactions,
  formatMoney,
}: WalletTransactionsTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-[120px]">Source</TableHead>
          <TableHead>Transaction</TableHead>
          <TableHead className="hidden sm:table-cell">Status</TableHead>
          <TableHead className="hidden md:table-cell">Reference</TableHead>
          <TableHead className="hidden lg:table-cell">Date</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="w-[88px] text-right"> </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {transactions.map((tx) => (
          <TableRow key={tx.id}>
            <TableCell>
              <SourceBadge source={tx.source} />
            </TableCell>
            <TableCell>
              <div className="min-w-0">
                <p className="font-medium text-slate-900">{tx.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {tx.description}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground sm:hidden">
                  {tx.statusLabel}
                  {" · "}
                  {new Date(tx.date).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </p>
              </div>
            </TableCell>
            <TableCell className="hidden sm:table-cell">
              <span
                className={cn(
                  "text-xs font-medium",
                  tx.kind === "pending" ? "text-amber-700" : "text-slate-700",
                )}
              >
                {tx.statusLabel}
              </span>
            </TableCell>
            <TableCell className="hidden font-mono text-xs text-muted-foreground md:table-cell">
              {tx.orderRef}
            </TableCell>
            <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
              {new Date(tx.date).toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </TableCell>
            <TableCell className="text-right">
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  tx.kind === "pending" ? "text-amber-600" : "text-slate-900",
                )}
              >
                {tx.kind === "pending" ? "" : "−"}
                {formatMoney(tx.amount, tx.currencyCode)}
              </span>
            </TableCell>
            <TableCell className="text-right">
              {tx.href ? (
                <Button variant="ghost" size="sm" className="h-8 px-2" asChild>
                  <TransactionLink tx={tx}>View</TransactionLink>
                </Button>
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function WalletTransactionsTableCaption() {
  return (
    <p className="border-t border-slate-100 px-4 py-2 text-xs text-muted-foreground">
      Health platform = pharmacy prescription co-pays. Marketplace = product
      purchases from the Mediloop shop.
    </p>
  );
}
