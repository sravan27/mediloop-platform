/**
 * PR-17 — Supplier marketplace analytics dashboard (aggregated metrics only).
 */

import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  fetchSupplierAnalyticsSummary,
  fetchSupplierAnalyticsTimeseries,
} from "@/services/supplierMarketplaceAnalyticsApi";

function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency || "EUR",
  }).format(cents / 100);
}

export default function SupplierMarketplaceAnalyticsPage() {
  const summaryQuery = useQuery({
    queryKey: ["supplier-marketplace-analytics-summary"],
    queryFn: () => fetchSupplierAnalyticsSummary(),
  });

  const timeseriesQuery = useQuery({
    queryKey: ["supplier-marketplace-analytics-timeseries"],
    queryFn: () => fetchSupplierAnalyticsTimeseries({ period: "day" }),
  });

  if (summaryQuery.isLoading) return <LoadingPanel message="Loading analytics…" />;
  if (summaryQuery.isError) {
    return (
      <ErrorPanel
        title="Could not load analytics"
        message={summaryQuery.error instanceof Error ? summaryQuery.error.message : "Unknown error"}
      />
    );
  }

  const summary = summaryQuery.data;

  return (
    <div className="space-y-6" data-testid="supplier-marketplace-analytics">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Marketplace analytics</h1>
          <p className="text-sm text-muted-foreground">
            Last 30 days · aggregated metrics only (no buyer identity).
          </p>
        </div>
        <Link to="/supplier/marketplace" className="text-sm text-primary hover:underline">
          Back to marketplace
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Views", value: summary.totalViews },
          { label: "Saved", value: summary.totalSaved },
          { label: "Cart adds", value: summary.totalCartAdds },
          { label: "Orders paid", value: summary.totalOrders },
        ].map((card) => (
          <Card key={card.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {card.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Gross revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {formatMoney(summary.grossRevenue, summary.currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Average rating
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {summary.averageRating == null ? "—" : summary.averageRating.toFixed(2)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Return rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {summary.returnRate == null
                ? "—"
                : `${(summary.returnRate * 100).toFixed(1)}%`}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Top products</CardTitle>
        </CardHeader>
        <CardContent>
          {summary.topProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No product activity in this period.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Views</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.topProducts.map((p) => (
                  <TableRow key={p.listingId}>
                    <TableCell>{p.publicTitle ?? p.listingId.slice(0, 8)}</TableCell>
                    <TableCell className="text-right">{p.views}</TableCell>
                    <TableCell className="text-right">{p.orders}</TableCell>
                    <TableCell className="text-right">
                      {formatMoney(p.revenue, summary.currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {summary.lowStockProducts.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Low / out of stock</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {summary.lowStockProducts.map((p) => (
                <li key={`${p.listingId}-${p.eventType}`}>
                  {p.publicTitle ?? p.listingId.slice(0, 8)} — {p.eventType.replace("_", " ")}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Daily trend</CardTitle>
        </CardHeader>
        <CardContent>
          {timeseriesQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading trend…</p>
          ) : timeseriesQuery.data?.points.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Day</TableHead>
                  <TableHead className="text-right">Views</TableHead>
                  <TableHead className="text-right">Cart adds</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {timeseriesQuery.data.points.map((pt) => (
                  <TableRow key={pt.periodStart}>
                    <TableCell>{pt.periodStart.slice(0, 10)}</TableCell>
                    <TableCell className="text-right">{pt.views}</TableCell>
                    <TableCell className="text-right">{pt.cartAdds}</TableCell>
                    <TableCell className="text-right">{pt.orders}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">No timeseries data yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
