import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Boxes, Store } from "lucide-react";
import {
  CatalogProductCard as SharedCatalogProductCard,
  type CatalogViewMode,
} from "@mediloop/catalog-ui";
import { Button } from "@/components/ui/button";
import type { ApiPharmacyStockListItem } from "@/services/pharmacyInventoryApi";
import { publishPharmacyMarketplaceProduct } from "@/services/pharmacyMarketplaceProductsApi";
import { mapInventoryItemToPresentation } from "@/lib/pharmacy/inventoryPresentationAdapter";
import { invalidatePharmacyStockQueries } from "@/lib/pharmacy/pharmacyStockQueries";

type InventoryBrowseCardProps = {
  item: ApiPharmacyStockListItem;
  viewMode: CatalogViewMode;
  onOpenDetail: () => void;
  onLinkCatalog?: (event: React.MouseEvent) => void;
};

function InventoryPlaceholderImage({ className }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-center bg-gradient-to-br from-teal-100 to-cyan-100 ${className ?? ""}`}
    >
      <Boxes className="h-10 w-10 text-teal-600/70" />
    </div>
  );
}

function supplierHint(item: ApiPharmacyStockListItem): string | null {
  if (item.hasPendingSupplierOrder) {
    return item.expectedRestockDate
      ? `Supplier order in progress · ETA ${item.expectedRestockDate}`
      : "Supplier order in progress";
  }
  if (item.availabilityStatus === "under_order") return "Marked under order";
  return null;
}

export function InventoryBrowseCard({
  item,
  viewMode,
  onOpenDetail,
  onLinkCatalog,
}: InventoryBrowseCardProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const presentation = mapInventoryItemToPresentation(item);
  const supplierNotice = supplierHint(item);

  const publishMutation = useMutation({
    mutationFn: () => publishPharmacyMarketplaceProduct(item.id),
    onSuccess: async (product) => {
      queryClient.invalidateQueries({ queryKey: ["pharmacy-marketplace-products"] });
      await invalidatePharmacyStockQueries(queryClient);
      navigate(`/pharmacy/marketplace-products/${product.stockItemId}`);
    },
  });

  const blockedReason = item.prescriptionRequired
    ? "Blocked: prescription required"
    : item.securedPrescriptionRequired
      ? "Blocked: secured prescription"
      : item.controlledSubstanceFlag
        ? "Blocked: controlled substance"
        : !item.isMarketplaceEligible
          ? "Not eligible for marketplace"
          : null;

  const showPublish = item.isMarketplaceEligible &&
    !item.prescriptionRequired &&
    !item.securedPrescriptionRequired &&
    !item.controlledSubstanceFlag;

  return (
    <SharedCatalogProductCard
      item={presentation}
      viewMode={viewMode}
      onClick={onOpenDetail}
      renderImage={({ className }) => <InventoryPlaceholderImage className={className} />}
      footerNotice={
        blockedReason ? (
          <p className="text-xs text-amber-800">{blockedReason}</p>
        ) : supplierNotice ? (
          <p className="text-xs text-muted-foreground">{supplierNotice}</p>
        ) : undefined
      }
      secondaryAction={
        !item.medicationCatalogId && onLinkCatalog ? (
          <Button
            size={viewMode === "grid" ? "sm" : "default"}
            variant="outline"
            onClick={onLinkCatalog}
          >
            Link databank
          </Button>
        ) : undefined
      }
      primaryAction={
        <div className="flex flex-wrap gap-2">
          {showPublish ? (
            <Button
              size={viewMode === "grid" ? "sm" : "default"}
              className="bg-violet-600 text-white hover:bg-violet-700"
              disabled={publishMutation.isPending}
              onClick={(event) => {
                event.stopPropagation();
                if (item.hasMarketplaceListing) {
                  navigate(`/pharmacy/marketplace-products/${item.id}`);
                } else {
                  publishMutation.mutate();
                }
              }}
            >
              <Store className="mr-1 h-4 w-4" />
              {item.hasMarketplaceListing ? "Marketplace" : "Publish"}
            </Button>
          ) : null}
          <Button
            size={viewMode === "grid" ? "sm" : "default"}
            variant="outline"
            className="border-teal-300 text-teal-800 hover:bg-teal-50"
            onClick={(event) => {
              event.stopPropagation();
              onOpenDetail();
            }}
          >
            View stock
          </Button>
        </div>
      }
    />
  );
}
