import { Heart, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ImageWithFallback } from "@/components/figma/ImageWithFallback";
import {
  CatalogProductCard as SharedCatalogProductCard,
  type CatalogViewMode,
} from "@mediloop/catalog-ui";
import { AddToListDialog } from "./AddToListDialog";
import { useLists } from "../../cart/ListsContext";
import { useCart } from "../../cart/CartContext";
import {
  type CatalogProduct,
  getCatalogComplianceState,
} from "../catalogCompliance";
import { PrescriptionReferenceNotice } from "./PrescriptionReferenceNotice";
import { mapWebsiteProductToPresentation } from "../catalogPresentationAdapter";

type Product = CatalogProduct & { subcategory: string };

interface CatalogProductCardProps {
  product: Product;
  viewMode: CatalogViewMode;
  onClick: () => void;
}

export function CatalogProductCard({ product, viewMode, onClick }: CatalogProductCardProps) {
  const { addToCart } = useCart();
  const { getListsContainingProduct } = useLists();
  const listsContainingProduct = getListsContainingProduct(product.id);
  const isInAnyList = listsContainingProduct.length > 0;
  const compliance = getCatalogComplianceState(product);
  const presentation = mapWebsiteProductToPresentation(product);

  const handleAddToCart = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!compliance.canAddToCart) return;
    addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      quantity: 1,
      image_url: product.image,
      category: product.category,
    });
  };

  const wishlistAction = (
    <AddToListDialog
      product={{
        id: product.id,
        name: product.name,
        price: product.price,
        image: product.image,
        category: product.category,
      }}
      trigger={
        <button type="button" className="group/heart rounded-full bg-white p-2 shadow-md transition-colors hover:bg-teal-50">
          <Heart
            className={`h-5 w-5 transition-colors ${
              isInAnyList ? "fill-teal-600 text-teal-600" : "text-gray-400 group-hover/heart:text-teal-600"
            }`}
          />
        </button>
      }
    />
  );

  const primaryAction = compliance.canAddToCart ? (
    <Button
      size={viewMode === "grid" ? "sm" : "default"}
      className="bg-gradient-to-r from-teal-600 to-cyan-600 text-white hover:from-teal-700 hover:to-cyan-700"
      onClick={handleAddToCart}
    >
      <ShoppingCart className={viewMode === "grid" ? "mr-1 h-4 w-4" : "mr-2 h-4 w-4"} />
      {viewMode === "grid" ? "Add" : "Add to Cart"}
    </Button>
  ) : (
    <Button variant="outline" disabled className="text-gray-500" size={viewMode === "grid" ? "sm" : "default"}>
      Not for sale here
    </Button>
  );

  return (
    <SharedCatalogProductCard
      item={presentation}
      viewMode={viewMode}
      onClick={onClick}
      topLeftAction={wishlistAction}
      renderImage={({ src, alt, className }) => (
        <ImageWithFallback src={src ?? ""} alt={alt} className={className} />
      )}
      overlayBadges={
        compliance.canAddToCart && product.stock < 10 && product.stock > 0 ? (
          <Badge className="absolute bottom-3 right-3 bg-red-500 text-white">Low Stock</Badge>
        ) : undefined
      }
      footerNotice={compliance.showPrescriptionNotice ? <PrescriptionReferenceNotice compact /> : undefined}
      primaryAction={primaryAction}
    />
  );
}
