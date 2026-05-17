import { Heart, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ImageWithFallback } from "@/components/figma/ImageWithFallback";
import { AddToListDialog } from "./AddToListDialog";
import { useLists } from "../../cart/ListsContext";
import { useCart } from "../../cart/CartContext";
import {
  type CatalogProduct,
  getCatalogComplianceState,
} from "../catalogCompliance";
import { PrescriptionReferenceNotice } from "./PrescriptionReferenceNotice";

type Product = CatalogProduct & { subcategory: string };

interface CatalogProductCardProps {
  product: Product;
  viewMode: "grid" | "list";
  onClick: () => void;
}

export function CatalogProductCard({ product, viewMode, onClick }: CatalogProductCardProps) {
  const { addToCart } = useCart();
  const { getListsContainingProduct } = useLists();
  const listsContainingProduct = getListsContainingProduct(product.id);
  const isInAnyList = listsContainingProduct.length > 0;
  const compliance = getCatalogComplianceState(product);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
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

  const priceLabel = compliance.canAddToCart
    ? `€${product.price.toFixed(2)}`
    : "Reference";

  const cartButton = compliance.canAddToCart ? (
    <Button
      size={viewMode === "grid" ? "sm" : "default"}
      className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white"
      onClick={handleAddToCart}
    >
      <ShoppingCart className={viewMode === "grid" ? "w-4 h-4 mr-1" : "w-4 h-4 mr-2"} />
      {viewMode === "grid" ? "Add" : "Add to Cart"}
    </Button>
  ) : (
    <Button variant="outline" disabled className="text-gray-500" size={viewMode === "grid" ? "sm" : "default"}>
      Not for sale here
    </Button>
  );

  if (viewMode === "list") {
    return (
      <Card className="p-6 hover:shadow-xl transition-all duration-300 border-gray-200 group cursor-pointer relative" onClick={onClick}>
        <div className="absolute top-4 right-4 z-10" onClick={(e) => e.stopPropagation()}>
          <AddToListDialog
            product={{
              id: product.id,
              name: product.name,
              price: product.price,
              image: product.image,
              category: product.category,
            }}
            trigger={
              <button type="button" className="p-2 rounded-full bg-white shadow-md hover:bg-teal-50 transition-colors group/heart">
                <Heart className={`w-5 h-5 transition-colors ${isInAnyList ? "text-teal-600 fill-teal-600" : "text-gray-400 group-hover/heart:text-teal-600"}`} />
              </button>
            }
          />
        </div>
        <div className="flex gap-6">
          <div className="w-32 h-32 rounded-xl overflow-hidden flex-shrink-0 bg-gray-100">
            <ImageWithFallback
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
            />
          </div>
          <div className="flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="text-xl text-gray-900 group-hover:text-teal-600 transition-colors">{product.name}</h3>
                  <p className="text-sm text-gray-600 mt-1">{product.description}</p>
                </div>
                {compliance.isReferenceOnly && (
                  <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50">
                    Reference only
                  </Badge>
                )}
              </div>
              <div className="flex gap-2 mt-2">
                <Badge variant="secondary" className="bg-gray-100 text-gray-700 capitalize text-xs">{product.subcategory}</Badge>
                <Badge variant="secondary" className="bg-gray-100 text-gray-700 text-xs">{product.type}</Badge>
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {compliance.showPrescriptionNotice && <PrescriptionReferenceNotice compact />}
              <div className="flex items-center justify-between">
                <div className="text-2xl text-teal-600">{priceLabel}</div>
                {cartButton}
              </div>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden hover:shadow-xl transition-all duration-300 border-gray-200 group cursor-pointer relative flex flex-col h-full" onClick={onClick}>
      <div className="absolute top-3 left-3 z-10" onClick={(e) => e.stopPropagation()}>
        <AddToListDialog
          product={{
            id: product.id,
            name: product.name,
            price: product.price,
            image: product.image,
            category: product.category,
          }}
          trigger={
            <button type="button" className="p-2 rounded-full bg-white shadow-md hover:bg-teal-50 transition-colors group/heart">
              <Heart className={`w-5 h-5 transition-colors ${isInAnyList ? "text-teal-600 fill-teal-600" : "text-gray-400 group-hover/heart:text-teal-600"}`} />
            </button>
          }
        />
      </div>
      <div className="relative">
        <div className="aspect-square bg-gray-100 overflow-hidden">
          <ImageWithFallback
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
          />
        </div>
        {compliance.isReferenceOnly && (
          <Badge className="absolute top-3 right-3 bg-amber-500 text-white">Reference only</Badge>
        )}
        {compliance.canAddToCart && product.stock < 10 && product.stock > 0 && (
          <Badge className="absolute bottom-3 right-3 bg-red-500 text-white">Low Stock</Badge>
        )}
      </div>
      <div className="p-5 space-y-3 flex flex-col flex-1">
        <div className="flex-1">
          <h3 className="text-lg text-gray-900 group-hover:text-teal-600 transition-colors mb-1">{product.name}</h3>
          <p className="text-sm text-gray-600 line-clamp-2">{product.description}</p>
        </div>
        {compliance.showPrescriptionNotice && <PrescriptionReferenceNotice compact />}
        <div className="flex gap-2">
          <Badge variant="secondary" className="bg-gray-100 text-gray-700 text-xs">{product.subcategory}</Badge>
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-gray-100 mt-auto">
          <div className="text-2xl text-teal-600">{priceLabel}</div>
          {cartButton}
        </div>
      </div>
    </Card>
  );
}
