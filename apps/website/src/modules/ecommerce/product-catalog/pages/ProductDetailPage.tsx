import { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, ShoppingCart, Share2, Star, Check, Truck, Shield, Package, Info } from "lucide-react";
import {
  CatalogDetailLayout,
  CatalogDetailTabs,
  CatalogPrevNextNav,
} from "@mediloop/catalog-ui";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ImageWithFallback } from "@/components/figma/ImageWithFallback";
import { Skeleton } from "@/components/ui/skeleton";
import { AddToListDialog } from "../components/AddToListDialog";
import { PrescriptionReferenceNotice } from "../components/PrescriptionReferenceNotice";
import { type CatalogProduct, getCatalogComplianceState } from "../catalogCompliance";
import { getPublicCatalogProductById } from "../catalogProductLookup";
import { useCart } from "../../cart/CartContext";
import { toast } from "sonner";

type Product = CatalogProduct & {
  rating?: number;
  reviews?: number;
  sku?: string;
};

const DETAIL_EXTRAS: Record<string, Partial<Product>> = {
  "1": { rating: 4.5, reviews: 127, sku: "DH-FM-001" },
  "2": { rating: 4.7, reviews: 203, sku: "VP-MV-002" },
  "13": { rating: 4.9, reviews: 1547, sku: "APL-AW9-GPS" },
};

export function ProductDetailPage() {
  const { id: productId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);

  const navigationData = location.state as {
    products?: { id: string; name: string; image: string }[];
    currentIndex?: number;
    sortOrder?: string;
    filters?: unknown;
  } | null;

  const products = navigationData?.products || [];
  const currentIndex = navigationData?.currentIndex ?? -1;
  const sortOrder = navigationData?.sortOrder || "newest";

  const prevProduct = currentIndex > 0 ? products[currentIndex - 1] : null;
  const nextProduct = currentIndex >= 0 && currentIndex < products.length - 1 ? products[currentIndex + 1] : null;

  const handleNavigateToProduct = (targetProductId: string) => {
    const newIndex = products.findIndex((entry) => entry.id === targetProductId);
    navigate(`/products/${targetProductId}?sort=${sortOrder}`, {
      state: {
        products,
        currentIndex: newIndex,
        sortOrder,
        filters: navigationData?.filters,
      },
    });
  };

  useEffect(() => {
    setTimeout(() => {
      if (productId) {
        const base = getPublicCatalogProductById(productId);
        if (base) {
          setProduct({ ...base, ...DETAIL_EXTRAS[productId] });
        } else {
          setProduct(null);
        }
      } else {
        setProduct(null);
      }
      setIsLoading(false);
    }, 500);
  }, [productId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <Skeleton className="mb-8 h-10 w-32" />
          <div className="grid gap-12 lg:grid-cols-2">
            <Skeleton className="h-96 w-full rounded-2xl" />
            <div className="space-y-4">
              <Skeleton className="h-12 w-3/4" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-white to-cyan-50">
        <Card className="p-12 text-center">
          <Package className="mx-auto mb-4 h-16 w-16 text-gray-300" />
          <h2 className="mb-2 text-2xl text-gray-900">Product Not Found</h2>
          <p className="mb-6 text-gray-600">The product you're looking for doesn't exist.</p>
          <Button onClick={() => navigate("/products")}>Back to Products</Button>
        </Card>
      </div>
    );
  }

  const images = [product.image, product.image, product.image];
  const compliance = getCatalogComplianceState(product);

  const handleAddToCart = () => {
    if (!compliance.canAddToCart) return;
    addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      quantity,
      image_url: product.image,
      category: product.category,
    });
    toast.success("Added to cart");
  };

  const detailTabs = [
    {
      id: "details",
      label: "Details",
      content: (
        <>
          <Card className="p-6">
            <h3 className="mb-4 text-xl text-gray-900">Product Details</h3>
            <div className="space-y-3 text-gray-600">
              <div className="flex">
                <span className="w-32">Category:</span>
                <span>{product.category}</span>
              </div>
              <div className="flex">
                <span className="w-32">Type:</span>
                <span>{product.type}</span>
              </div>
              {product.brand ? (
                <div className="flex">
                  <span className="w-32">Brand:</span>
                  <span>{product.brand}</span>
                </div>
              ) : null}
              {product.sku ? (
                <div className="flex">
                  <span className="w-32">SKU:</span>
                  <span>{product.sku}</span>
                </div>
              ) : null}
            </div>
          </Card>
          <CatalogPrevNextNav
            className="mt-6"
            previous={prevProduct ? { id: prevProduct.id, title: prevProduct.name, imageUrl: prevProduct.image } : null}
            next={nextProduct ? { id: nextProduct.id, title: nextProduct.name, imageUrl: nextProduct.image } : null}
            onNavigate={handleNavigateToProduct}
            renderThumbnail={({ src, alt, className }) => (
              <ImageWithFallback src={src ?? ""} alt={alt} className={className} />
            )}
          />
        </>
      ),
    },
    {
      id: "reviews",
      label: "Reviews",
      content: (
        <Card className="p-6">
          <h3 className="mb-4 text-xl text-gray-900">Customer Reviews</h3>
          <p className="text-gray-600">Reviews feature coming soon...</p>
        </Card>
      ),
    },
    {
      id: "shipping",
      label: "Shipping",
      content: (
        <Card className="p-6">
          <h3 className="mb-4 text-xl text-gray-900">Shipping Information</h3>
          <div className="space-y-4 text-gray-600">
            <p>
              <strong>Standard Delivery:</strong> 2-3 business days - €4.99
            </p>
            <p>
              <strong>Express Delivery:</strong> Next business day - €9.99
            </p>
            <p>
              <strong>Free Delivery:</strong> On orders over €50
            </p>
          </div>
        </Card>
      ),
    },
  ];

  return (
    <CatalogDetailLayout
      breadcrumb={
        <button
          type="button"
          onClick={() => navigate("/products")}
          className="flex items-center gap-2 text-teal-600 transition-colors hover:text-teal-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Products</span>
        </button>
      }
      gallery={
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl bg-white shadow-lg">
            <ImageWithFallback
              src={images[selectedImage]}
              alt={product.name}
              className="aspect-square w-full object-cover"
            />
            {product.stock < 10 ? (
              <Badge className="absolute left-4 top-4 bg-red-500 text-white">Only {product.stock} left!</Badge>
            ) : null}
            {compliance.isReferenceOnly ? (
              <Badge className="absolute right-4 top-4 bg-amber-500 text-white">Reference only</Badge>
            ) : null}
          </div>
          <div className="grid grid-cols-4 gap-4">
            {images.map((img, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedImage(idx)}
                className={`overflow-hidden rounded-lg border-2 transition-all ${
                  selectedImage === idx ? "border-teal-500 shadow-md" : "border-gray-200 hover:border-teal-300"
                }`}
              >
                <ImageWithFallback src={img} alt={`${product.name} ${idx + 1}`} className="aspect-square w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      }
      summary={
        <div className="space-y-6">
          <div>
            <div className="mb-2 flex items-start justify-between">
              <div className="flex-1">
                <Badge variant="secondary" className="mb-2 bg-teal-100 text-teal-700">
                  {product.category}
                </Badge>
                <h1 className="mb-2 text-3xl text-gray-900 lg:text-4xl">{product.name}</h1>
                {product.brand ? <p className="text-gray-600">by {product.brand}</p> : null}
              </div>
              <div className="flex gap-2">
                <AddToListDialog
                  product={{
                    id: product.id,
                    name: product.name,
                    price: product.price,
                    image: product.image,
                    category: product.category,
                  }}
                />
                <Button variant="outline" size="icon" className="rounded-full">
                  <Share2 className="h-5 w-5" />
                </Button>
              </div>
            </div>
            {product.rating ? (
              <div className="flex items-center gap-2">
                <div className="flex items-center">
                  {[...Array(5)].map((_, index) => (
                    <Star
                      key={index}
                      className={`h-5 w-5 ${
                        index < Math.floor(product.rating!) ? "fill-amber-400 text-amber-400" : "text-gray-300"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm text-gray-600">
                  {product.rating} ({product.reviews} reviews)
                </span>
              </div>
            ) : null}
          </div>

          {compliance.showPrescriptionNotice ? <PrescriptionReferenceNotice /> : null}

          <div className="border-y border-gray-200 py-6">
            <div className="text-4xl text-teal-600">
              {compliance.canAddToCart ? `€${product.price.toFixed(2)}` : "Reference listing"}
            </div>
            {product.sku ? <p className="mt-2 text-sm text-gray-500">SKU: {product.sku}</p> : null}
          </div>

          <div>
            <h3 className="mb-2 text-lg text-gray-900">Product Description</h3>
            <p className="leading-relaxed text-gray-600">{product.description}</p>
          </div>

          <Card className="border-teal-200 bg-teal-50 p-4">
            <div className="flex items-center gap-2">
              <Check className="h-5 w-5 text-teal-600" />
              <span className="text-teal-700">
                {product.stock > 10 ? "In Stock" : `Only ${product.stock} left in stock`}
              </span>
            </div>
          </Card>

          {compliance.canAddToCart ? (
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm text-gray-700">Quantity</label>
                <div className="flex items-center gap-4">
                  <div className="flex items-center rounded-lg border border-gray-300">
                    <button type="button" onClick={() => setQuantity(Math.max(1, quantity - 1))} className="px-4 py-2 transition-colors hover:bg-gray-100">
                      -
                    </button>
                    <span className="min-w-[60px] border-x border-gray-300 px-6 py-2 text-center">{quantity}</span>
                    <button type="button" onClick={() => setQuantity(Math.min(product.stock, quantity + 1))} className="px-4 py-2 transition-colors hover:bg-gray-100">
                      +
                    </button>
                  </div>
                  <span className="text-sm text-gray-600">{product.stock} available</span>
                </div>
              </div>
              <Button size="lg" className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 py-6 text-white hover:from-teal-700 hover:to-cyan-700" onClick={handleAddToCart}>
                <ShoppingCart className="mr-2 h-5 w-5" /> Add to Cart
              </Button>
            </div>
          ) : (
            <Button size="lg" variant="outline" disabled className="w-full text-gray-500">
              Not available for marketplace purchase
            </Button>
          )}

          <Card className="p-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-start gap-3">
                <Truck className="mt-1 h-5 w-5 text-teal-600" />
                <div>
                  <div className="text-sm text-gray-900">Free Delivery</div>
                  <div className="text-xs text-gray-600">On orders over €50</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Shield className="mt-1 h-5 w-5 text-teal-600" />
                <div>
                  <div className="text-sm text-gray-900">Secure Payment</div>
                  <div className="text-xs text-gray-600">100% protected</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Package className="mt-1 h-5 w-5 text-teal-600" />
                <div>
                  <div className="text-sm text-gray-900">Easy Returns</div>
                  <div className="text-xs text-gray-600">30-day return policy</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Info className="mt-1 h-5 w-5 text-teal-600" />
                <div>
                  <div className="text-sm text-gray-900">Expert Support</div>
                  <div className="text-xs text-gray-600">24/7 customer care</div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      }
      below={<CatalogDetailTabs tabs={detailTabs} defaultTabId="details" />}
    />
  );
}
