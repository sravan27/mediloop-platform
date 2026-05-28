import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createSupplierListingFromCatalog,
  fetchSupplierCatalogPublishGuard,
  fetchSupplierMarketplaceEntitlements,
  publishSupplierMarketplaceListing,
  supplierComplianceStatusLabel,
} from "@/services/supplierMarketplaceApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

type Props = {
  catalogItemId: string;
  canManage: boolean;
};

export function SupplierCatalogPublishPanel({ catalogItemId, canManage }: Props) {
  const queryClient = useQueryClient();

  const { data: entitlements } = useQuery({
    queryKey: ["supplier-marketplace-entitlement"],
    queryFn: fetchSupplierMarketplaceEntitlements,
  });

  const { data: guard, isLoading: guardLoading } = useQuery({
    queryKey: ["supplier-catalog-publish-guard", catalogItemId],
    queryFn: () => fetchSupplierCatalogPublishGuard(catalogItemId),
    enabled: Boolean(catalogItemId),
  });

  const publishFlow = useMutation({
    mutationFn: async () => {
      const created = await createSupplierListingFromCatalog(catalogItemId);
      return await publishSupplierMarketplaceListing(created.listing.id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["supplier-marketplace-listings"] });
      await queryClient.invalidateQueries({
        queryKey: ["supplier-catalog-publish-guard", catalogItemId],
      });
    },
  });

  const entitled = entitlements?.enabled === true;
  const canPublish = entitled && canManage && guard?.allowed === true;

  return (
    <Card data-testid="supplier-catalog-publish-panel">
      <CardHeader className="py-3">
        <CardTitle className="text-sm font-medium">Public marketplace</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          B2B catalogue rows are not automatically public. Publish eligible products separately
          to the Mediloop marketplace.
        </p>
        {guardLoading ? (
          <p className="text-muted-foreground">Checking compliance…</p>
        ) : guard ? (
          <Badge
            variant={guard.allowed ? "default" : "secondary"}
            data-testid="supplier-catalog-compliance-badge"
          >
            {supplierComplianceStatusLabel(guard.complianceStatus)}
          </Badge>
        ) : null}
        {guard && !guard.allowed && guard.reasons.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {guard.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}
        {canPublish ? (
          <Button
            data-testid="supplier-publish-to-marketplace"
            disabled={publishFlow.isPending}
            onClick={() => publishFlow.mutate()}
          >
            {publishFlow.isPending ? "Publishing…" : "Publish to marketplace"}
          </Button>
        ) : null}
        {!entitled && canManage ? (
          <p className="text-amber-800" data-testid="supplier-marketplace-not-entitled">
            Marketplace publishing entitlement is required. Contact Mediloop to enable supplier
            marketplace publishing.
          </p>
        ) : null}
        {publishFlow.isError && publishFlow.error instanceof PrescriptionsApiError ? (
          <p className="text-destructive">{publishFlow.error.message}</p>
        ) : null}
        {publishFlow.isSuccess ? (
          <p className="text-emerald-700" data-testid="supplier-publish-success">
            Published to marketplace. It may appear on the public products page shortly.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
