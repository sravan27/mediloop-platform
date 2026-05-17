import { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, ShoppingCart, Heart, Share2, Star, Check, Truck, Shield, Package, Info, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ImageWithFallback } from "@/components/figma/ImageWithFallback";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AddToListDialog } from "../components/AddToListDialog";

// Mock product type (should match your actual product type)
interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  type: string;
  stock: number;
  prescription_required?: boolean;
  rating?: number;
  reviews?: number;
  brand?: string;
  sku?: string;
}

const MOCK_PRODUCTS: Record<string, Product> = {
  "1": {
    id: "1",
    name: "Face Moisturizer",
    description: "Daily hydrating face cream with hyaluronic acid. Formulated with natural ingredients to provide long-lasting moisture and protection for all skin types. This lightweight, non-greasy formula absorbs quickly to leave skin feeling soft, smooth, and refreshed.",
    price: 29.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=800",
    category: "Parapharmacy",
    type: "Skincare",
    stock: 45,
    prescription_required: false,
    rating: 4.5,
    reviews: 127,
    brand: "DermaHealth",
    sku: "DH-FM-001"
  },
  "2": {
    id: "2",
    name: "Multivitamin Complex",
    description: "Complete daily vitamin supplement with essential nutrients to support overall health and wellness.",
    price: 19.99,
    image: "https://images.unsplash.com/photo-1550572017-edd951aa8f72?w=800",
    category: "Parapharmacy",
    type: "Vitamins",
    stock: 120,
    prescription_required: false,
    rating: 4.7,
    reviews: 203,
    brand: "VitaPlus",
    sku: "VP-MV-002"
  },
  "13": {
    id: "13",
    name: "Apple Watch Series 9",
    description: "Advanced health tracking smartwatch with ECG, blood oxygen monitoring, and fitness tracking capabilities.",
    price: 399.99,
    image: "https://images.unsplash.com/photo-1434494878577-86c23bcb06b9?w=800",
    category: "Wearables",
    type: "Smart Watches",
    stock: 25,
    prescription_required: false,
    rating: 4.9,
    reviews: 1547,
    brand: "Apple",
    sku: "APL-AW9-GPS"
  }
};

export function ProductDetailPage() {
  const { id: productId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);

  // Get navigation data from location state
  const navigationData = location.state as {
    products?: { id: string; name: string; image: string }[];
    currentIndex?: number;
    sortOrder?: string;
    filters?: any;
  } | null;

  const products = navigationData?.products || [];
  const currentIndex = navigationData?.currentIndex ?? -1;
  const sortOrder = navigationData?.sortOrder || 'newest';

  // Get prev and next products
  const prevProduct = currentIndex > 0 ? products[currentIndex - 1] : null;
  const nextProduct = currentIndex >= 0 && currentIndex < products.length - 1 ? products[currentIndex + 1] : null;

  const handleNavigateToProduct = (targetProductId: string) => {
    const newIndex = products.findIndex(p => p.id === targetProductId);
    navigate(`/products/${targetProductId}?sort=${sortOrder}`, {
      state: {
        products,
        currentIndex: newIndex,
        sortOrder,
        filters: navigationData?.filters
      }
    });
  };

  useEffect(() => {
    // Simulate loading product data
    setTimeout(() => {
      if (productId && MOCK_PRODUCTS[productId]) {
        setProduct(MOCK_PRODUCTS[productId]);
      } else {
        // If product not found, use a default
        setProduct(MOCK_PRODUCTS["1"]);
      }
      setIsLoading(false);
    }, 500);
  }, [productId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <Skeleton className="h-10 w-32 mb-8" />
          <div className="grid lg:grid-cols-2 gap-12">
            <Skeleton className="w-full h-96 rounded-2xl" />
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
      <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50 flex items-center justify-center">
        <Card className="p-12 text-center">
          <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl text-gray-900 mb-2">Product Not Found</h2>
          <p className="text-gray-600 mb-6">The product you're looking for doesn't exist.</p>
          <Button onClick={() => navigate("/products")}>
            Back to Products
          </Button>
        </Card>
      </div>
    );
  }

  const images = [product.image, product.image, product.image]; // Mock multiple images

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <button
            onClick={() => navigate("/products")}
            className="flex items-center gap-2 text-teal-600 hover:text-teal-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Products</span>
          </button>
        </div>
      </div>

      {/* Product Details */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid lg:grid-cols-2 gap-12">
          {/* Product Images */}
          <div className="space-y-4">
            <div className="relative rounded-2xl overflow-hidden bg-white shadow-lg">
              <ImageWithFallback
                src={images[selectedImage]}
                alt={product.name}
                className="w-full aspect-square object-cover"
              />
              {product.stock < 10 && (
                <Badge className="absolute top-4 left-4 bg-red-500 text-white">
                  Only {product.stock} left!
                </Badge>
              )}
              {product.prescription_required && (
                <Badge className="absolute top-4 right-4 bg-amber-500 text-white">
                  Prescription Required
                </Badge>
              )}
            </div>
            
            {/* Thumbnail images */}
            <div className="grid grid-cols-4 gap-4">
              {images.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImage(idx)}
                  className={`rounded-lg overflow-hidden border-2 transition-all ${
                    selectedImage === idx ? "border-teal-500 shadow-md" : "border-gray-200 hover:border-teal-300"
                  }`}
                >
                  <ImageWithFallback
                    src={img}
                    alt={`${product.name} ${idx + 1}`}
                    className="w-full aspect-square object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Product Info */}
          <div className="space-y-6">
            {/* Header */}
            <div>
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <Badge variant="secondary" className="bg-teal-100 text-teal-700 mb-2">
                    {product.category}
                  </Badge>
                  <h1 className="text-3xl lg:text-4xl text-gray-900 mb-2">
                    {product.name}
                  </h1>
                  {product.brand && (
                    <p className="text-gray-600">by {product.brand}</p>
                  )}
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
                    <Share2 className="w-5 h-5" />
                  </Button>
                </div>
              </div>

              {/* Rating */}
              {product.rating && (
                <div className="flex items-center gap-2">
                  <div className="flex items-center">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`w-5 h-5 ${
                          i < Math.floor(product.rating!)
                            ? "fill-amber-400 text-amber-400"
                            : "text-gray-300"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-sm text-gray-600">
                    {product.rating} ({product.reviews} reviews)
                  </span>
                </div>
              )}
            </div>

            {/* Price */}
            <div className="border-y border-gray-200 py-6">
              <div className="text-4xl text-teal-600">
                €{product.price.toFixed(2)}
              </div>
              {product.sku && (
                <p className="text-sm text-gray-500 mt-2">SKU: {product.sku}</p>
              )}
            </div>

            {/* Description */}
            <div>
              <h3 className="text-lg text-gray-900 mb-2">Product Description</h3>
              <p className="text-gray-600 leading-relaxed">{product.description}</p>
            </div>

            {/* Stock Status */}
            <Card className="p-4 bg-teal-50 border-teal-200">
              <div className="flex items-center gap-2">
                <Check className="w-5 h-5 text-teal-600" />
                <span className="text-teal-700">
                  {product.stock > 10 ? "In Stock" : `Only ${product.stock} left in stock`}
                </span>
              </div>
            </Card>

            {/* Quantity and Add to Cart */}
            <div className="space-y-4">
              <div>
                <label className="text-sm text-gray-700 mb-2 block">Quantity</label>
                <div className="flex items-center gap-4">
                  <div className="flex items-center border border-gray-300 rounded-lg">
                    <button
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="px-4 py-2 hover:bg-gray-100 transition-colors"
                    >
                      -
                    </button>
                    <span className="px-6 py-2 border-x border-gray-300 min-w-[60px] text-center">
                      {quantity}
                    </span>
                    <button
                      onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                      className="px-4 py-2 hover:bg-gray-100 transition-colors"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-sm text-gray-600">
                    {product.stock} available
                  </span>
                </div>
              </div>

              <div className="flex gap-4">
                <Button
                  size="lg"
                  className="flex-1 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white py-6"
                >
                  <ShoppingCart className="w-5 h-5 mr-2" />
                  Add to Cart
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="border-teal-600 text-teal-600 hover:bg-teal-50"
                >
                  Buy Now
                </Button>
              </div>
            </div>

            {/* Features */}
            <Card className="p-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-start gap-3">
                  <Truck className="w-5 h-5 text-teal-600 mt-1" />
                  <div>
                    <div className="text-sm text-gray-900">Free Delivery</div>
                    <div className="text-xs text-gray-600">On orders over €50</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Shield className="w-5 h-5 text-teal-600 mt-1" />
                  <div>
                    <div className="text-sm text-gray-900">Secure Payment</div>
                    <div className="text-xs text-gray-600">100% protected</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Package className="w-5 h-5 text-teal-600 mt-1" />
                  <div>
                    <div className="text-sm text-gray-900">Easy Returns</div>
                    <div className="text-xs text-gray-600">30-day return policy</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Info className="w-5 h-5 text-teal-600 mt-1" />
                  <div>
                    <div className="text-sm text-gray-900">Expert Support</div>
                    <div className="text-xs text-gray-600">24/7 customer care</div>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>

        {/* Additional Information Tabs */}
        <div className="mt-16">
          <Tabs defaultValue="details" className="w-full">
            <TabsList className="grid w-full max-w-md grid-cols-3">
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="reviews">Reviews</TabsTrigger>
              <TabsTrigger value="shipping">Shipping</TabsTrigger>
            </TabsList>
            
            <TabsContent value="details" className="mt-6">
              <Card className="p-6">
                <h3 className="text-xl text-gray-900 mb-4">Product Details</h3>
                <div className="space-y-3 text-gray-600">
                  <div className="flex">
                    <span className="w-32">Category:</span>
                    <span>{product.category}</span>
                  </div>
                  <div className="flex">
                    <span className="w-32">Type:</span>
                    <span>{product.type}</span>
                  </div>
                  {product.brand && (
                    <div className="flex">
                      <span className="w-32">Brand:</span>
                      <span>{product.brand}</span>
                    </div>
                  )}
                  {product.sku && (
                    <div className="flex">
                      <span className="w-32">SKU:</span>
                      <span>{product.sku}</span>
                    </div>
                  )}
                </div>
              </Card>

              {/* Product Navigation - Previous/Next */}
              {(prevProduct || nextProduct) && (
                <Card className="mt-6 p-6 border-gray-200">
                  <div className="flex items-center justify-between gap-4">
                    {/* Previous Product */}
                    {prevProduct ? (
                      <button
                        onClick={() => handleNavigateToProduct(prevProduct.id)}
                        className="flex items-center gap-4 group flex-1 text-left hover:bg-teal-50 p-4 rounded-lg transition-all"
                      >
                        <ChevronLeft className="w-6 h-6 text-teal-600 flex-shrink-0" />
                        <div className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-gray-100">
                          <ImageWithFallback
                            src={prevProduct.image}
                            alt={prevProduct.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-gray-500 mb-1">Previous Product</p>
                          <p className="text-sm text-gray-900 group-hover:text-teal-600 transition-colors line-clamp-1">
                            {prevProduct.name}
                          </p>
                        </div>
                      </button>
                    ) : (
                      <div className="flex-1"></div>
                    )}

                    {/* Next Product */}
                    {nextProduct ? (
                      <button
                        onClick={() => handleNavigateToProduct(nextProduct.id)}
                        className="flex items-center gap-4 group flex-1 text-right hover:bg-teal-50 p-4 rounded-lg transition-all justify-end"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-gray-500 mb-1">Next Product</p>
                          <p className="text-sm text-gray-900 group-hover:text-teal-600 transition-colors line-clamp-1">
                            {nextProduct.name}
                          </p>
                        </div>
                        <div className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-gray-100">
                          <ImageWithFallback
                            src={nextProduct.image}
                            alt={nextProduct.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <ChevronRight className="w-6 h-6 text-teal-600 flex-shrink-0" />
                      </button>
                    ) : (
                      <div className="flex-1"></div>
                    )}
                  </div>
                </Card>
              )}
            </TabsContent>
            
            <TabsContent value="reviews" className="mt-6">
              <Card className="p-6">
                <h3 className="text-xl text-gray-900 mb-4">Customer Reviews</h3>
                <p className="text-gray-600">Reviews feature coming soon...</p>
              </Card>
            </TabsContent>
            
            <TabsContent value="shipping" className="mt-6">
              <Card className="p-6">
                <h3 className="text-xl text-gray-900 mb-4">Shipping Information</h3>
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
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}