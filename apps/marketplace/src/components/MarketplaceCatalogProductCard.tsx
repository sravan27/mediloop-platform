"use client";

import { CatalogProductCard, type CatalogViewMode } from "@mediloop/catalog-ui";
import {
  getCatalogComplianceState,
  mapCatalogProductToPresentation,
  type CatalogBrowseProduct,
} from "@mediloop/public-marketplace-catalog";
import { Button } from "@mediloop/ui";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import { MarketplaceSaveProductButton } from "@/components/MarketplaceSaveProductButton";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";
import type { SponsoredLabel } from "@/lib/marketplaceAds";

type Props = {
  product: CatalogBrowseProduct;
  viewMode: CatalogViewMode;
  onNavigate: () => void;
  sponsoredLabel?: SponsoredLabel;
};

export function MarketplaceCatalogProductCard({
  product,
  viewMode,
  onNavigate,
  sponsoredLabel,
}: Props) {
  const { addItem } = useMarketplaceCart();
  const compliance = getCatalogComplianceState(product);
  const presentation = mapCatalogProductToPresentation(product);

  return (
    <CatalogProductCard
      item={presentation}
      viewMode={viewMode}
      onClick={onNavigate}
      renderImage={({ src, alt, className }) => (
        <ImageWithFallback src={src} alt={alt} className={className} />
      )}
      topLeftAction={
        compliance.canAddToCart ? (
          <MarketplaceSaveProductButton listingId={product.id} className="relative" />
        ) : null
      }
      overlayBadges={
        sponsoredLabel ? (
          <span
            className="absolute left-3 top-3 z-10 rounded-md bg-gray-900/80 px-2 py-0.5 text-xs font-medium text-white"
            data-testid="marketplace-sponsored-badge"
          >
            {sponsoredLabel}
          </span>
        ) : null
      }
      primaryAction={
        compliance.canAddToCart ? (
          <Button
            type="button"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              addItem({
                id: product.id,
                listingId: product.id,
                name: product.name,
                price: product.price,
                imageUrl: product.image,
                category: product.category,
              });
            }}
          >
            Add to cart
          </Button>
        ) : (
          <span className="text-xs text-gray-500">Not for public sale</span>
        )
      }
    />
  );
}
