/**
 * Operational detail for a single supplier order (timeline, lines, stock).
 */

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusTimeline } from "@/components/prescriptions/StatusTimeline";
import {
  buildSupplierOrderTimeline,
  formatStaffUserId,
  mergeStockReceiptViews,
  summarizeLineItems,
} from "@/lib/pharmacy/supplierOrderTimeline";
import type {
  ApiSupplierOrderStockImpact,
  SupplierOrderDetailResponse,
} from "@/services/pharmacySupplierApi";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function receiveStateLabel(
  state: "pending" | "partial" | "complete",
): string {
  switch (state) {
    case "complete":
      return "Fully received";
    case "partial":
      return "Partially received";
    default:
      return "Pending receipt";
  }
}

export interface SupplierOrderDetailPanelProps {
  detail: SupplierOrderDetailResponse;
  sessionStockImpacts?: ApiSupplierOrderStockImpact[] | null;
}

export function SupplierOrderDetailPanel({
  detail,
  sessionStockImpacts,
}: SupplierOrderDetailPanelProps) {
  const { order, items, actors, stockReceipts } = detail;
  const lineSummaries = summarizeLineItems(items);
  const timeline = buildSupplierOrderTimeline(order, items);
  const stockRows = mergeStockReceiptViews(
    stockReceipts ?? [],
    sessionStockImpacts ?? null,
  );

  return (
    <div className="space-y-4" data-testid="supplier-order-detail">
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Order timeline</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <StatusTimeline
            steps={timeline}
            caption="What was ordered, submitted, and received into stock."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Audit</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 pt-0 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">Created</p>
            <p>{formatDate(order.createdAt)}</p>
            <p className="text-xs text-muted-foreground">
              {formatStaffUserId(actors?.createdByUserId ?? order.createdByUserId)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Submitted</p>
            <p>{formatDate(order.submittedAt)}</p>
            <p className="text-xs text-muted-foreground">
              {formatStaffUserId(actors?.submittedByUserId)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Fully received</p>
            <p>{formatDate(order.receivedAt)}</p>
            <p className="text-xs text-muted-foreground">
              {formatStaffUserId(actors?.receivedByUserId)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Expected delivery</p>
            <p>{order.expectedDeliveryDate ?? "—"}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Line items</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Medication</TableHead>
                <TableHead className="text-right">Ordered</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lineSummaries.map((line) => (
                <TableRow key={line.id} data-line-receive-state={line.receiveState}>
                  <TableCell>
                    <div className="font-medium">{line.medicationName}</div>
                    <div className="text-xs text-muted-foreground">
                      {line.medicationCodeSystem} · {line.medicationCode}
                    </div>
                    {line.supplierSku && (
                      <div className="text-xs text-muted-foreground">
                        B2B SKU {line.supplierSku}
                        {line.packSize != null ? ` · pack ${line.packSize}` : ""}
                        {line.regulatoryType
                          ? ` · ${line.regulatoryType.replace(/_/g, " ")}`
                          : ""}
                        {line.unitCost != null && line.currency
                          ? ` · ${line.unitCost} ${line.currency}`
                          : line.unitCost != null
                          ? ` · ${line.unitCost}`
                          : ""}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {line.quantityOrdered}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {line.quantityReceived}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {line.quantityRemaining}
                  </TableCell>
                  <TableCell className="text-sm">
                    {receiveStateLabel(line.receiveState)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Stock impact history</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-0 text-sm">
          {stockRows.length === 0 ? (
            <p className="text-muted-foreground">
              No stock movements recorded for this order yet. Receiving goods
              will book units into inventory.
            </p>
          ) : (
            stockRows.map((row) => (
              <div
                key={row.key}
                className="flex flex-wrap justify-between gap-2 border-t pt-2 first:border-t-0 first:pt-0"
              >
                <span className="font-medium">{row.label}</span>
                <span className="text-muted-foreground tabular-nums">
                  {row.detail}
                  {row.receivedAt ? ` · ${formatDate(row.receivedAt)}` : ""}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
