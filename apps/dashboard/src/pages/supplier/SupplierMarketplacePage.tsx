/**
 * Supplier marketplace publishing — listings and entitlement.
 */

import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/auth/useAuth";
import { Badge } from "@/components/ui/badge";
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
import { SupplierMarketplaceEntitlementBanner } from "@/components/supplier/SupplierMarketplaceEntitlementBanner";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  fetchSupplierMarketplaceEntitlements,
  listSupplierMarketplaceListings,
  publishSupplierMarketplaceListing,
  supplierComplianceStatusLabel,
  unpublishSupplierMarketplaceListing,
} from "@/services/supplierMarketplaceApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export default function SupplierMarketplacePage() {
  const { userRole } = useAuth();
  const canManage = userRole === "supplier_admin";
  const queryClient = useQueryClient();

  const { data: entitlements, isLoading: entitlementsLoading } = useQuery({
    queryKey: ["supplier-marketplace-entitlement"],
    queryFn: fetchSupplierMarketplaceEntitlements,
  });

  const listingsQuery = useQuery({
    queryKey: ["supplier-marketplace-listings"],
    queryFn: listSupplierMarketplaceListings,
  });

  const publishMutation = useMutation({
    mutationFn: publishSupplierMarketplaceListing,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["supplier-marketplace-listings"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-marketplace-entitlement"] });
    },
  });

  const unpublishMutation = useMutation({
    mutationFn: unpublishSupplierMarketplaceListing,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["supplier-marketplace-listings"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-marketplace-entitlement"] });
    },
  });

  return (
    <div className="space-y-4" data-testid="supplier-marketplace-page">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Marketplace</h1>
        <p className="text-sm text-muted-foreground">
          Publish eligible public-safe products from your B2B catalogue to the Mediloop marketplace.
        </p>
      </div>

      <SupplierMarketplaceEntitlementBanner
        entitlements={entitlements}
        loading={entitlementsLoading}
      />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between py-3">
          <CardTitle className="text-sm font-medium">Marketplace listings</CardTitle>
          <Button variant="outline" size="sm" asChild>
            <Link to="/supplier/products">Publish from catalogue</Link>
          </Button>
        </CardHeader>
        <CardContent className="pt-0">
          {listingsQuery.isLoading && <LoadingPanel label="Loading listings…" />}
          {listingsQuery.isError && (
            <ErrorPanel
              message={
                listingsQuery.error instanceof PrescriptionsApiError
                  ? listingsQuery.error.message
                  : "Could not load marketplace listings."
              }
              onRetry={() => listingsQuery.refetch()}
            />
          )}
          {!listingsQuery.isLoading &&
            !listingsQuery.isError &&
            (listingsQuery.data?.items.length ?? 0) === 0 && (
              <EmptyState
                title="No marketplace listings"
                description="Open a catalogue product and publish eligible items to the public marketplace."
              />
            )}
          {(listingsQuery.data?.items.length ?? 0) > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Compliance</TableHead>
                  <TableHead className="text-right">Public price</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {listingsQuery.data!.items.map((listing) => (
                  <TableRow key={listing.id}>
                    <TableCell className="font-medium">{listing.title}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {listing.supplierSku ?? "—"}
                    </TableCell>
                    <TableCell>{listing.status}</TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {supplierComplianceStatusLabel(listing.complianceStatus)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {(listing.publicPriceCents / 100).toFixed(2)} {listing.currency}
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage && listing.status !== "published" && entitlements?.enabled ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={publishMutation.isPending}
                          onClick={() => publishMutation.mutate(listing.id)}
                        >
                          Publish
                        </Button>
                      ) : null}
                      {canManage && listing.status === "published" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={unpublishMutation.isPending}
                          onClick={() => unpublishMutation.mutate(listing.id)}
                        >
                          Unpublish
                        </Button>
                      ) : null}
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
