/**
 * Pharmacy B2B supplier catalogue — browse SKUs and start a supplier order draft.
 */

import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { fetchPharmacySupplierCatalog } from "@/services/pharmacySupplierApi";
import { ArrowLeft, ShoppingCart } from "lucide-react";

function PharmacySupplierCatalogContent() {
  const { supplierId } = useParams<{ supplierId: string }>();
  const [search, setSearch] = React.useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["pharmacy-supplier-catalog", supplierId, search],
    queryFn: () =>
      fetchPharmacySupplierCatalog(supplierId!, { search: search || undefined, limit: 100 }),
    enabled: Boolean(supplierId),
  });

  if (!supplierId) {
    return <ErrorPanel title="Missing supplier" message="No supplier selected." />;
  }

  if (isLoading) {
    return <LoadingPanel title="Loading catalogue…" />;
  }

  if (error) {
    return (
      <ErrorPanel
        title="Could not load catalogue"
        message={error instanceof Error ? error.message : "Unknown error"}
      />
    );
  }

  const items = data?.items ?? [];
  const supplierName =
    items[0]?.supplierTradingName ||
    items[0]?.supplierLegalName ||
    "Supplier";

  return (
    <div className="container max-w-5xl py-8 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/pharmacy/find-suppliers">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Find suppliers
          </Link>
        </Button>
        <Button size="sm" asChild>
          <Link to={`/pharmacy/supplier-orders?supplierId=${supplierId}`}>
            <ShoppingCart className="h-4 w-4 mr-1" />
            Supplier orders
          </Link>
        </Button>
      </div>

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">{supplierName} — B2B catalogue</h1>
        <p className="text-sm text-muted-foreground">
          Procurement catalogue only — not on the patient marketplace. To publish SKUs,
          the supplier uses their workspace under Catalog (/supplier/products). Create
          lines on Supplier orders to submit a purchase request (pharmacy–supplier link
          may be required to order).
        </p>
        <Input
          placeholder="Search SKU or product name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-md"
        />
      </header>

      {items.length === 0 ? (
        <EmptyState
          title="No active catalogue items"
          description="Ask the supplier to add and activate products in their supplier workspace (Catalog). You can still create a supplier order manually from Supplier orders if you are linked."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <Card key={item.productId}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base leading-snug">
                  {item.displayName}
                </CardTitle>
                <p className="text-xs text-muted-foreground font-mono">
                  SKU {item.supplierSku}
                </p>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {item.unitPrice} {item.currency}
                  {item.packSize > 1 ? ` · pack ${item.packSize}` : ""}
                </span>
                <Badge variant="outline">{item.availabilityStatus}</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PharmacySupplierCatalogPage() {
  return (
    <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}>
      <PharmacySupplierCatalogContent />
    </ProtectedRoute>
  );
}
