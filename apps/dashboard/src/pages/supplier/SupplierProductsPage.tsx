/**
 * Supplier B2B catalogue list — Track A P4.
 */

import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/auth/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  SupplierProductAvailabilityBadge,
  SupplierProductStatusBadge,
} from "@/components/supplier/SupplierProductStatusBadge";
import { regulationTypeLabel } from "@/lib/supplier/supplierProductCopy";
import { listSupplierProducts } from "@/services/supplierProductsApi";
import { SupplierInactiveWorkspaceBanner } from "@/components/supplier/SupplierInactiveWorkspaceBanner";
import { isSupplierInactiveWorkspaceError } from "@/lib/supplier/supplierInactiveWorkspace";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export default function SupplierProductsPage() {
  const { userRole } = useAuth();
  const canManage = userRole === "supplier_admin";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["supplier-products"],
    queryFn: () => listSupplierProducts({ limit: 100 }),
  });

  const inactive = isSupplierInactiveWorkspaceError(error);

  return (
    <div className="space-y-4" data-testid="supplier-products-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">B2B catalogue</h1>
          <p className="text-sm text-muted-foreground">
            Manage wholesaler SKUs for approved pharmacy buyers. Not public marketplace.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild data-testid="supplier-import-catalog">
              <Link to="/supplier/catalog/import">Import JSON</Link>
            </Button>
            <Button asChild data-testid="supplier-new-product">
              <Link to="/supplier/products/new">New product</Link>
            </Button>
          </div>
        )}
      </div>

      {!canManage && (
        <p
          className="text-sm text-muted-foreground"
          data-testid="supplier-catalog-read-only"
        >
          Read-only access. Contact a supplier administrator to edit the catalogue.
        </p>
      )}

      {inactive && <SupplierInactiveWorkspaceBanner />}

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Products</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading && <LoadingPanel label="Loading catalogue…" />}
          {isError && !inactive && (
            <ErrorPanel
              message={
                error instanceof PrescriptionsApiError
                  ? error.message
                  : "Could not load products."
              }
              onRetry={() => refetch()}
            />
          )}
          {!isLoading && !isError && (data?.items.length ?? 0) === 0 && (
            <EmptyState
              title="No catalogue products"
              description="Create your first B2B SKU for linked pharmacies."
            />
          )}
          {!isLoading && !isError && (data?.items.length ?? 0) > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Regulation</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Availability</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data!.items.map((row) => (
                  <TableRow key={row.productId}>
                    <TableCell className="font-mono text-xs">{row.supplierSku}</TableCell>
                    <TableCell className="font-medium">{row.displayName}</TableCell>
                    <TableCell className="text-sm">
                      {regulationTypeLabel(row.regulatoryType)}
                    </TableCell>
                    <TableCell>
                      <SupplierProductStatusBadge status={row.status} />
                    </TableCell>
                    <TableCell>
                      <SupplierProductAvailabilityBadge
                        availability={row.availabilityStatus}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.unitPrice} {row.currency}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="link" className="h-auto p-0" asChild>
                        <Link to={`/supplier/products/${row.productId}`}>View</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
