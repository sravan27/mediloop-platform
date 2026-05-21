/**
 * Pharmacy marketplace product detail — public listing draft from stock.
 */

import * as React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Store } from "lucide-react";
import {
  CatalogDetailLayout,
  CatalogDetailTabs,
} from "@mediloop/catalog-ui";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import PharmacistLayout from "@/components/layout/PharmacistLayout";
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { MarketplaceProductEditDialog } from "@/components/pharmacy/MarketplaceProductEditDialog";
import { MarketplaceProductPreviewDialog } from "@/components/pharmacy/MarketplaceProductPreviewDialog";
import {
  getPharmacyMarketplaceProduct,
  upsertPharmacyMarketplaceListing,
} from "@/services/pharmacyMarketplaceProductsApi";

function PharmacyMarketplaceProductDetailInner() {
  const { stockItemId } = useParams<{ stockItemId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { enabled: apiEnabled } = usePharmacyOperationalApi();
  const [editOpen, setEditOpen] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["pharmacy-marketplace-product", stockItemId],
    queryFn: () => getPharmacyMarketplaceProduct(stockItemId!),
    enabled: Boolean(stockItemId && apiEnabled),
  });

  const visibilityMutation = useMutation({
    mutationFn: () =>
      upsertPharmacyMarketplaceListing(data!.stockItemId, {
        isPubliclyVisible: !data!.isPubliclyVisible,
        publicTitle: data!.publicTitle,
        regulatoryType: data!.regulatoryType ?? "parapharmacy",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["pharmacy-marketplace-product", stockItemId],
      });
      queryClient.invalidateQueries({ queryKey: ["pharmacy-marketplace-products"] });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => navigate("/pharmacy/marketplace-products")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to marketplace products
        </Button>
        <ErrorPanel
          title="Product not found"
          message="This item may be ineligible (Rx, secured, or controlled) or no longer in stock."
        />
      </div>
    );
  }

  const listingTab = (
    <div className="space-y-4 text-sm">
      <h3 className="font-medium text-gray-900">{data.publicTitle}</h3>
      {data.publicSubtitle ? (
        <p className="text-muted-foreground">{data.publicSubtitle}</p>
      ) : null}
      {data.publicDescription ? (
        <p className="text-gray-600">{data.publicDescription}</p>
      ) : (
        <p className="italic text-muted-foreground">No public description yet.</p>
      )}
      <div className="grid grid-cols-[10rem_1fr] gap-2">
        <span className="font-medium">Public price</span>
        <span>{data.publicPrice ? `€${data.publicPrice}` : "—"}</span>
        <span className="font-medium">Category</span>
        <span>{data.categoryLabel ?? "—"}</span>
        <span className="font-medium">Regulation</span>
        <span>{data.regulatoryType?.replace(/_/g, " ") ?? "Not set"}</span>
      </div>
    </div>
  );

  const inventoryTab = (
    <div className="space-y-3 text-sm text-gray-600">
      <div className="grid grid-cols-[10rem_1fr] gap-3">
        <span className="font-medium text-gray-900">Stock item</span>
        <span className="font-mono text-xs">{data.stockItemId}</span>
        <span className="font-medium text-gray-900">Medication</span>
        <span>{data.medicationName}</span>
        <span className="font-medium text-gray-900">Code</span>
        <span>
          {data.medicationCodeSystem}:{data.medicationCode}
        </span>
        <span className="font-medium text-gray-900">Quantity</span>
        <span>
          {data.quantityAvailable} available
          {data.isLowStock ? " (low stock)" : ""}
        </span>
        <span className="font-medium text-gray-900">Databank link</span>
        <span>
          {data.medicationCatalogId ? (
            <Link
              to={`/pharmacy/medication-catalog/${data.medicationCatalogId}`}
              className="text-violet-700 hover:underline"
            >
              {data.catalogDisplayName ?? "View in databank"}
            </Link>
          ) : (
            "Not linked"
          )}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Operational inventory stays private; only listing fields above are intended for
        public display.
      </p>
    </div>
  );

  const mediaTab = (
    <div className="space-y-4">
      <div className="flex h-48 items-center justify-center rounded-xl border bg-gradient-to-br from-violet-100 to-fuchsia-100">
        <Store className="h-16 w-16 text-violet-500/50" />
      </div>
      <p className="text-sm text-muted-foreground">
        {data.imageUrl
          ? `Image URL: ${data.imageUrl}`
          : "No product image yet. Upload pipeline is not in scope for this phase."}
      </p>
    </div>
  );

  const complianceTab = (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap gap-2">
        {data.isPubliclyVisible ? (
          <Badge className="bg-emerald-600">Publicly visible</Badge>
        ) : (
          <Badge variant="secondary">Hidden from public</Badge>
        )}
        {data.regulatoryType ? (
          <Badge variant="outline">{data.regulatoryType.replace(/_/g, " ")}</Badge>
        ) : null}
      </div>
      <p className="text-gray-600">
        Only OTC, parapharmacy, wellness, cosmetics, wearables, and public medical devices
        from inventory can be listed. Prescription, secured, and controlled catalog rows are
        blocked at the API layer and never appear in this workspace.
      </p>
      <p className="text-xs text-muted-foreground">
        Listing ID: {data.listingId ?? "none (draft)"}
      </p>
    </div>
  );

  return (
    <>
      <CatalogDetailLayout
        className="rounded-2xl"
        breadcrumb={
          <button
            type="button"
            onClick={() => navigate("/pharmacy/marketplace-products")}
            className="flex items-center gap-2 text-violet-700 transition-colors hover:text-violet-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Marketplace products</span>
          </button>
        }
        gallery={
          <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
            <div className="flex aspect-square items-center justify-center bg-gradient-to-br from-violet-100 to-fuchsia-100">
              <Store className="h-24 w-24 text-violet-500/50" />
            </div>
          </div>
        }
        summary={
          <div className="space-y-6">
            <div>
              <div className="mb-2 flex flex-wrap gap-2">
                {data.isPubliclyVisible ? (
                  <Badge className="bg-emerald-600">Visible</Badge>
                ) : (
                  <Badge variant="secondary">Hidden</Badge>
                )}
                {data.isLowStock ? <Badge variant="destructive">Low stock</Badge> : null}
                {data.regulatoryType ? (
                  <Badge variant="outline">
                    {data.regulatoryType.replace(/_/g, " ")}
                  </Badge>
                ) : null}
              </div>
              <h1 className="text-3xl text-gray-900 lg:text-4xl">{data.publicTitle}</h1>
              {data.publicSubtitle ? (
                <p className="mt-2 text-gray-600">{data.publicSubtitle}</p>
              ) : (
                <p className="mt-2 text-gray-600">{data.medicationName}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setPreviewOpen(true)}>
                Preview listing
              </Button>
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                Edit listing
              </Button>
              <Button
                onClick={() => visibilityMutation.mutate()}
                disabled={visibilityMutation.isPending}
              >
                {data.isPubliclyVisible ? "Hide from public" : "Make visible"}
              </Button>
            </div>
            <Card className="border-violet-200 bg-violet-50/50 p-4 text-sm text-violet-900">
              Full public marketplace publication and checkout are not enabled in this
              phase.
            </Card>
          </div>
        }
        below={
          <CatalogDetailTabs
            tabs={[
              { id: "listing", label: "Public listing", content: listingTab },
              { id: "inventory", label: "Inventory linkage", content: inventoryTab },
              { id: "media", label: "Images / media", content: mediaTab },
              {
                id: "compliance",
                label: "Visibility / compliance",
                content: complianceTab,
              },
            ]}
            defaultTabId="listing"
          />
        }
      />

      <MarketplaceProductEditDialog
        item={data}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
      <MarketplaceProductPreviewDialog
        item={data}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />
    </>
  );
}

export default function PharmacyMarketplaceProductDetailPage() {
  return (
    <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}>
      <PharmacistLayout>
        <PharmacyMarketplaceProductDetailInner />
      </PharmacistLayout>
    </ProtectedRoute>
  );
}
