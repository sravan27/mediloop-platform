import { Store } from "lucide-react";
import {
  CatalogProductCard as SharedCatalogProductCard,
  type CatalogViewMode,
} from "@mediloop/catalog-ui";
import { Button } from "@/components/ui/button";
import type { ApiPharmacyMarketplaceProduct } from "@/services/pharmacyMarketplaceProductsApi";
import { mapMarketplaceProductToPresentation } from "@/lib/pharmacy/marketplaceProductPresentationAdapter";

type MarketplaceProductBrowseCardProps = {
  item: ApiPharmacyMarketplaceProduct;
  viewMode: CatalogViewMode;
  onOpenDetail: () => void;
  onToggleVisibility: () => void;
  onEditListing: () => void;
  onPreview: () => void;
  visibilityPending?: boolean;
};

function MarketplacePlaceholderImage({ className }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-center bg-gradient-to-br from-violet-100 to-fuchsia-100 ${className ?? ""}`}
    >
      <Store className="h-10 w-10 text-violet-600/70" />
    </div>
  );
}

export function MarketplaceProductBrowseCard({
  item,
  viewMode,
  onOpenDetail,
  onToggleVisibility,
  onEditListing,
  onPreview,
  visibilityPending,
}: MarketplaceProductBrowseCardProps) {
  const presentation = mapMarketplaceProductToPresentation(item);

  return (
    <SharedCatalogProductCard
      item={presentation}
      viewMode={viewMode}
      onClick={onOpenDetail}
      renderImage={({ className }) => (
        <MarketplacePlaceholderImage className={className} />
      )}
      footerNotice={
        item.medicationCatalogId ? (
          <p className="text-xs text-muted-foreground">
            Linked inventory · {item.catalogDisplayName ?? item.medicationName}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Inventory row · not linked to databank
          </p>
        )
      }
      secondaryAction={
        <Button
          size={viewMode === "grid" ? "sm" : "default"}
          variant="outline"
          onClick={(event) => {
            event.stopPropagation();
            onPreview();
          }}
        >
          Preview
        </Button>
      }
      primaryAction={
        <div className="flex flex-wrap gap-2">
          <Button
            size={viewMode === "grid" ? "sm" : "default"}
            variant={item.isPubliclyVisible ? "secondary" : "default"}
            className={
              item.isPubliclyVisible
                ? undefined
                : "border-violet-300 text-violet-800 hover:bg-violet-50"
            }
            disabled={visibilityPending}
            onClick={(event) => {
              event.stopPropagation();
              onToggleVisibility();
            }}
          >
            {item.isPubliclyVisible ? "Hide" : "Make visible"}
          </Button>
          <Button
            size={viewMode === "grid" ? "sm" : "default"}
            variant="outline"
            onClick={(event) => {
              event.stopPropagation();
              onEditListing();
            }}
          >
            Edit listing
          </Button>
        </div>
      }
    />
  );
}
