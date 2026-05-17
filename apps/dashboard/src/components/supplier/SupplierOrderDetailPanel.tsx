/**
 * Sanitized supplier purchase order detail (no PHI).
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
import { buildSupplierPortalOrderTimeline } from "@/lib/supplier/supplierOrderTimeline";
import type { ApiSanitizedSupplierOrderDetail } from "@/services/supplierApi";
import { SupplierOrderStatusBadge } from "./SupplierOrderStatusBadge";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export interface SupplierOrderDetailPanelProps {
  detail: ApiSanitizedSupplierOrderDetail;
}

export function SupplierOrderDetailPanel({ detail }: SupplierOrderDetailPanelProps) {
  const timeline = buildSupplierPortalOrderTimeline(detail);

  return (
    <div className="space-y-4" data-testid="supplier-portal-order-detail">
      <Card>
        <CardHeader className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold">
              {detail.pharmacyDisplayName}
            </CardTitle>
            <SupplierOrderStatusBadge status={detail.status} />
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 pt-0 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">Buyer account</p>
            <p>{detail.buyerAccountCode ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Expected delivery</p>
            <p>{detail.expectedDeliveryDate ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Submitted</p>
            <p>{formatDate(detail.submittedAt)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Last updated</p>
            <p>{formatDate(detail.updatedAt)}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Order timeline</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <StatusTimeline
            steps={timeline}
            caption="Wholesaler fulfilment through pharmacy receipt."
          />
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
                <TableHead>Product</TableHead>
                <TableHead>SKU / reference</TableHead>
                <TableHead className="text-right">Ordered</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.lineItems.map((line) => (
                <TableRow key={line.orderItemId}>
                  <TableCell className="font-medium">
                    {line.medicationName}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {line.medicationCodeSystem} · {line.medicationCode}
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
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}