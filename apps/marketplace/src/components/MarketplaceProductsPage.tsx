"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Package,
  ChevronRight,
  ChevronDown,
  X,
  ShoppingCart,
  Filter,
  Star,
  TruckIcon,
  Shield,
} from "lucide-react";
import {
  CatalogBrowseLayout,
  CatalogFilterSidebar,
  CatalogPagination,
  CatalogProductGrid,
  CatalogSearchBar,
  CatalogSortSelect,
  CatalogViewToggle,
  type CatalogSortOption,
  type CatalogViewMode,
} from "@mediloop/catalog-ui";
import {
  fetchPublicMarketplaceCatalog,
  countCatalogProductsMatching,
  filterAndSortCatalogProducts,
  paginateCatalogProducts,
  normalizeBrowseProduct,
  type CatalogBrowseProduct,
  type CatalogSortKey,
} from "@mediloop/public-marketplace-catalog";
import {
  Button,
  Card,
  Badge,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@mediloop/ui";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import { Skeleton } from "@/components/ui/Skeleton";
import { MarketplaceCatalogProductCard } from "@/components/MarketplaceCatalogProductCard";
import { MarketplaceSponsoredCarousel } from "@/components/MarketplaceSponsoredCarousel";
import {
  fetchAdPlacements,
  type PublicAdPlacementItem,
  type SponsoredLabel,
} from "@/lib/marketplaceAds";

const SORT_OPTIONS: CatalogSortOption[] = [
  { value: "newest", label: "Newest First" },
  { value: "name", label: "Name (A-Z)" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "popular", label: "Most Popular" },
];

type Product = CatalogBrowseProduct & { subcategory?: string };

interface CategoryStructure {
  value: string;
  label: string;
  icon: string;
  subcategories: {
    title: string;
    items: string[];
  }[];
}

interface Brand {
  id: string;
  name: string;
  logo: string;
  description: string;
  featured: boolean;
}

const FEATURED_BRANDS: Brand[] = [
  {
    id: "1",
    name: "DermaHealth",
    logo: "https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=200&h=100&fit=crop",
    description: "Premium skincare solutions",
    featured: true,
  },
  {
    id: "2",
    name: "VitaPlus",
    logo: "https://images.unsplash.com/photo-1607013407627-6ee7b4bb8af1?w=200&h=100&fit=crop",
    description: "Complete vitamin supplements",
    featured: true,
  },
  {
    id: "3",
    name: "Apple",
    logo: "https://images.unsplash.com/photo-1611651338412-8403fa6e3599?w=200&h=100&fit=crop",
    description: "Advanced health technology",
    featured: true,
  },
  {
    id: "4",
    name: "Fitbit",
    logo: "https://images.unsplash.com/photo-1611532736597-de2d4265fba3?w=200&h=100&fit=crop",
    description: "Fitness tracking devices",
    featured: true,
  },
  {
    id: "5",
    name: "Garmin",
    logo: "https://images.unsplash.com/photo-1608528421876-6c96d8fa3480?w=200&h=100&fit=crop",
    description: "Sports & wellness watches",
    featured: true,
  },
  {
    id: "6",
    name: "PharmaCare",
    logo: "https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=200&h=100&fit=crop",
    description: "Trusted pharmaceutical brand",
    featured: true,
  },
  {
    id: "7",
    name: "NutriLife",
    logo: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=200&h=100&fit=crop",
    description: "Natural health supplements",
    featured: true,
  },
  {
    id: "8",
    name: "BabyFirst",
    logo: "https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=200&h=100&fit=crop",
    description: "Premium baby care products",
    featured: true,
  },
  {
    id: "9",
    name: "Samsung",
    logo: "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=200&h=100&fit=crop",
    description: "Smart health wearables",
    featured: true,
  },
  {
    id: "10",
    name: "Omron",
    logo: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=200&h=100&fit=crop",
    description: "Medical monitoring devices",
    featured: true,
  },
  {
    id: "11",
    name: "L'Oréal",
    logo: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=200&h=100&fit=crop",
    description: "Beauty & skincare leader",
    featured: true,
  },
  {
    id: "12",
    name: "Neutrogena",
    logo: "https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=200&h=100&fit=crop",
    description: "Dermatologist recommended",
    featured: true,
  },
];

type MarketplaceProductsPageProps = {
  products: CatalogBrowseProduct[];
  fetchError?: string | null;
  apiBase?: string;
};

export function MarketplaceProductsPage({
  products: initialProducts,
  fetchError: initialFetchError = null,
  apiBase = "http://localhost:8000",
}: MarketplaceProductsPageProps) {
  const router = useRouter();
  const [products, setProducts] = useState(initialProducts);
  const [fetchError, setFetchError] = useState<string | null>(initialFetchError);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [sortBy, setSortBy] = useState<CatalogSortKey>("newest");
  const [viewMode, setViewMode] = useState<CatalogViewMode>("grid");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [sponsoredSearch, setSponsoredSearch] = useState<PublicAdPlacementItem[]>([]);
  const [sponsoredCategory, setSponsoredCategory] = useState<PublicAdPlacementItem[]>([]);
  const [sponsoredFeatured, setSponsoredFeatured] = useState<PublicAdPlacementItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      try {
        const catalog = await fetchPublicMarketplaceCatalog({
          apiBase: apiBase.replace(/\/+$/, ""),
        });
        if (cancelled) return;
        setProducts(catalog.map((product) => normalizeBrowseProduct(product)));
        setFetchError(
          catalog.length ? null : "No published marketplace listings returned from the API.",
        );
      } catch (error) {
        if (!cancelled) {
          setFetchError(
            error instanceof Error
              ? error.message
              : "Could not reach the Mediloop marketplace API.",
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const base = apiBase.replace(/\/+$/, "");
      const [featured, search, category] = await Promise.all([
        fetchAdPlacements(base, { placement: "homepage", limit: 8 }),
        searchTerm
          ? fetchAdPlacements(base, { placement: "search", limit: 6 })
          : Promise.resolve([]),
        selectedCategory
          ? fetchAdPlacements(base, {
            placement: "category",
            category: selectedCategory,
            limit: 6,
          })
          : Promise.resolve([]),
      ]);
      if (cancelled) return;
      setSponsoredFeatured(featured);
      setSponsoredSearch(search);
      setSponsoredCategory(category);
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase, searchTerm, selectedCategory]);

  const sponsoredLabelsByListingId = useMemo(() => {
    const map = new Map<string, SponsoredLabel>();
    for (const item of [...sponsoredSearch, ...sponsoredCategory, ...sponsoredFeatured]) {
      map.set(item.listingId, item.sponsoredLabel);
    }
    return map;
  }, [sponsoredCategory, sponsoredFeatured, sponsoredSearch]);

  const allProducts = useMemo(
    () => products.map((p) => normalizeBrowseProduct(p) as Product),
    [products],
  );

  const categoryStructures: CategoryStructure[] = [
    {
      value: "parapharmacy",
      label: "Parapharmacy",
      icon: "🧴",
      subcategories: [
        {
          title: "Skincare",
          items: ["Face Care", "Body Care", "Sun Protection", "Anti-Aging"],
        },
        {
          title: "Vitamins & Supplements",
          items: ["Multivitamins", "Vitamin D", "Omega-3", "Probiotics"],
        },
        {
          title: "Baby Care",
          items: ["Diapers", "Baby Food", "Baby Hygiene", "Baby Safety"],
        },
        {
          title: "First Aid",
          items: ["Bandages", "Antiseptics", "Pain Relief", "Wound Care"],
        },
      ],
    },
    {
      value: "wearables",
      label: "Wearables",
      icon: "⌚",
      subcategories: [
        {
          title: "Smart Watches",
          items: ["Apple Watch", "Fitbit", "Samsung Galaxy Watch", "Garmin"],
        },
        {
          title: "Health Monitors",
          items: ["Blood Pressure", "Glucose Monitors", "Heart Rate", "Sleep Trackers"],
        },
        {
          title: "Fitness Trackers",
          items: ["Activity Bands", "Step Counters", "Calorie Trackers", "Sports Watches"],
        },
        {
          title: "Medical Devices",
          items: ["Schiller", "Kligo", "Connected Scales", "Smart Thermometers"],
        },
      ],
    },
  ];

  const getProductCount = (category?: string, subcategory?: string, type?: string) =>
    countCatalogProductsMatching(allProducts, category, subcategory, type);

  const filteredAndSortedProducts = useMemo(
    () =>
      filterAndSortCatalogProducts(
        allProducts,
        {
          searchTerm,
          category: selectedCategory,
          subcategory: selectedSubcategory,
          type: selectedType,
          brand: selectedBrand,
        },
        sortBy,
      ),
    [
      allProducts,
      searchTerm,
      selectedCategory,
      selectedSubcategory,
      selectedType,
      selectedBrand,
      sortBy,
    ],
  );

  const clearFilters = () => {
    setSelectedCategory(null);
    setSelectedSubcategory(null);
    setSelectedType(null);
    setSearchTerm("");
  };

  const hasActiveFilters = selectedCategory || selectedSubcategory || selectedType || searchTerm;

  const boostedProducts = useMemo(() => {
    if (!searchTerm || sponsoredSearch.length === 0) return filteredAndSortedProducts;
    const boostedIds = new Set(sponsoredSearch.map((item) => item.listingId));
    const boosted = filteredAndSortedProducts.filter((product) => boostedIds.has(product.id));
    const rest = filteredAndSortedProducts.filter((product) => !boostedIds.has(product.id));
    return [...boosted, ...rest];
  }, [filteredAndSortedProducts, searchTerm, sponsoredSearch]);

  const { pageItems: paginatedProducts, totalPages } = paginateCatalogProducts(
    boostedProducts,
    currentPage,
    itemsPerPage,
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory, selectedSubcategory, selectedType, selectedBrand, itemsPerPage]);

  const handleProductClick = (productId: string) => {
    router.push(`/products/${encodeURIComponent(productId)}?sort=${sortBy}`);
  };

  const toggleCategory = (categoryValue: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(categoryValue)) {
      newExpanded.delete(categoryValue);
    } else {
      newExpanded.add(categoryValue);
    }
    setExpandedCategories(newExpanded);
  };

  const FilterSection = () => (
    <div className="space-y-4">
      <div>
        <h3 className="mb-4 text-lg text-gray-900">Categories</h3>
        <div className="space-y-2">
          {categoryStructures.map((category) => {
            const isExpanded = expandedCategories.has(category.value);
            const categoryCount = getProductCount(category.value);

            return (
              <div key={category.value} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleCategory(category.value)}
                  className={`flex w-full items-center gap-3 rounded-xl p-3 transition-all ${
                    selectedCategory === category.value && !selectedSubcategory
                      ? "border-2 border-teal-500 bg-gradient-to-r from-teal-50 to-cyan-50"
                      : "border border-gray-200 bg-white hover:border-teal-300 hover:bg-teal-50"
                  }`}
                >
                  <span className="text-2xl">{category.icon}</span>
                  <span
                    className={`flex-1 text-left text-sm ${
                      selectedCategory === category.value && !selectedSubcategory
                        ? "text-teal-700"
                        : "text-gray-700"
                    }`}
                  >
                    {category.label}
                  </span>
                  <Badge variant="secondary" className="bg-gray-200 text-xs text-gray-700">
                    {categoryCount}
                  </Badge>
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-gray-500" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-gray-500" />
                  )}
                </button>

                {isExpanded ? (
                  <div className="ml-4 mt-1 space-y-1">
                    {category.subcategories.map((subcat) => {
                      const subcatCount = getProductCount(category.value, subcat.title);
                      const isSubcatExpanded = selectedSubcategory === subcat.title;

                      return (
                        <div key={subcat.title} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory(category.value);
                              setSelectedSubcategory(
                                selectedSubcategory === subcat.title ? null : subcat.title,
                              );
                              setSelectedType(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg p-2 text-sm transition-all ${
                              selectedSubcategory === subcat.title
                                ? "border border-teal-500 bg-teal-100 text-teal-700"
                                : "text-gray-700 hover:bg-gray-100"
                            }`}
                          >
                            <span>{subcat.title}</span>
                            <Badge variant="secondary" className="bg-gray-200 text-xs text-gray-700">
                              {subcatCount}
                            </Badge>
                          </button>

                          {isSubcatExpanded ? (
                            <div className="ml-4 space-y-1">
                              {subcat.items.map((item) => {
                                const typeCount = getProductCount(
                                  category.value,
                                  subcat.title,
                                  item,
                                );

                                return (
                                  <button
                                    key={item}
                                    type="button"
                                    onClick={() => {
                                      setSelectedCategory(category.value);
                                      setSelectedSubcategory(subcat.title);
                                      setSelectedType(selectedType === item ? null : item);
                                    }}
                                    className={`flex w-full items-center justify-between rounded-lg p-2 text-xs transition-all ${
                                      selectedType === item
                                        ? "border border-teal-300 bg-teal-50 text-teal-700"
                                        : "text-gray-600 hover:bg-gray-50"
                                    }`}
                                  >
                                    <span>{item}</span>
                                    <Badge
                                      variant="secondary"
                                      className="bg-gray-100 text-xs text-gray-600"
                                    >
                                      {typeCount}
                                    </Badge>
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {hasActiveFilters ? (
        <Button
          variant="outline"
          onClick={clearFilters}
          className="w-full border-gray-300 hover:bg-gray-50"
        >
          <X className="mr-2 h-4 w-4" />
          Clear All Filters
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50">
      {fetchError ? (
        <div
          className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-sm text-amber-950"
          data-testid="marketplace-api-error"
        >
          <strong>Live catalog unavailable.</strong> {fetchError} Ensure the Deno backend is
          running at <code>{apiBase}</code> and marketplace listings are published.
        </div>
      ) : null}
      <section className="bg-gradient-to-r from-teal-600 to-cyan-600 py-20 text-white">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
            <div className="space-y-6">
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-2 backdrop-blur-sm">
                <Package className="h-4 w-4" />
                <span className="text-sm">All Products</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl">Pharmacy & Wellness Products</h1>

              <p className="text-xl text-teal-50">
                Discover our complete range of pharmaceutical and parapharmaceutical products,
                delivered to your door
              </p>

              <div className="grid grid-cols-3 gap-4 pt-4">
                <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-sm">
                  <div className="mb-1 text-3xl">1000+</div>
                  <div className="text-sm text-teal-100">Products</div>
                </div>
                <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-sm">
                  <div className="mb-1 text-3xl">24/7</div>
                  <div className="text-sm text-teal-100">Availability</div>
                </div>
                <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-sm">
                  <div className="mb-1 text-3xl">Fast</div>
                  <div className="text-sm text-teal-100">Delivery</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-2">
                <Button
                  className="rounded-xl bg-white px-8 py-6 text-teal-600 shadow-lg hover:bg-teal-50"
                  onClick={() =>
                    document.querySelector("#products-section")?.scrollIntoView({ behavior: "smooth" })
                  }
                >
                  <Package className="mr-2 h-5 w-5" />
                  Browse All Products
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl border-2 border-white bg-transparent px-8 py-6 text-white hover:bg-white/10"
                  asChild
                >
                  <Link href="/cart">
                    <ShoppingCart className="mr-2 h-5 w-5" />
                    View Cart
                  </Link>
                </Button>
              </div>
            </div>

            <div className="relative">
              <div className="relative overflow-hidden rounded-3xl shadow-2xl">
                <img
                  src="/images/pharmacist-hero.png"
                  alt="Mediloop Pharmacist"
                  className="h-auto w-full"
                />
              </div>

              <div className="absolute -left-6 -top-6 hidden rounded-2xl bg-white p-4 shadow-xl lg:block">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-100">
                    <Star className="h-6 w-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Top Quality</div>
                    <div className="text-xs text-gray-500">Certified products</div>
                  </div>
                </div>
              </div>

              <div className="absolute -bottom-6 -right-6 hidden rounded-2xl bg-white p-4 shadow-xl lg:block">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-cyan-100">
                    <TruckIcon className="h-6 w-6 text-cyan-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Fast Delivery</div>
                    <div className="text-xs text-gray-500">Same-day available</div>
                  </div>
                </div>
              </div>

              <div className="absolute -right-6 top-1/2 hidden -translate-y-1/2 transform rounded-2xl bg-white p-4 shadow-xl xl:block">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
                    <Shield className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Secure & Safe</div>
                    <div className="text-xs text-gray-500">Trusted pharmacy</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-gray-200 bg-white py-12">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mb-8 text-center">
            <h2 className="mb-2 text-3xl text-gray-900">Featured Brands</h2>
            <p className="text-gray-600">Trusted partners in your health journey</p>
          </div>

          <div className="relative px-16">
            <Carousel
              opts={{
                align: "start",
                loop: true,
              }}
              className="w-full"
            >
              <CarouselContent className="-ml-2 md:-ml-4">
                {FEATURED_BRANDS.map((brand) => {
                  const brandProductCount = allProducts.filter((p) => p.brand === brand.name).length;

                  return (
                    <CarouselItem
                      key={brand.id}
                      className="basis-full pl-2 sm:basis-1/2 md:basis-1/3 md:pl-4 lg:basis-1/4"
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        className={`group cursor-pointer rounded-lg border-2 bg-white p-4 transition-all duration-300 hover:shadow-lg sm:p-6 ${
                          selectedBrand === brand.name
                            ? "border-teal-500 bg-teal-50"
                            : "border-gray-200 hover:border-teal-300"
                        }`}
                        onClick={() => {
                          if (selectedBrand === brand.name) {
                            setSelectedBrand(null);
                          } else {
                            setSelectedBrand(brand.name);
                            document
                              .querySelector("#products-section")
                              ?.scrollIntoView({ behavior: "smooth" });
                          }
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            if (selectedBrand === brand.name) {
                              setSelectedBrand(null);
                            } else {
                              setSelectedBrand(brand.name);
                              document
                                .querySelector("#products-section")
                                ?.scrollIntoView({ behavior: "smooth" });
                            }
                          }
                        }}
                      >
                        <div className="mb-3 aspect-[4/3] overflow-hidden rounded-lg bg-gradient-to-br from-gray-100 to-gray-200">
                          <ImageWithFallback
                            src={brand.logo}
                            alt={brand.name}
                            className="h-full w-full object-contain p-4 transition-transform duration-300 group-hover:scale-110"
                          />
                        </div>
                        <div className="text-center">
                          <h3
                            className={`mb-1 text-xs sm:text-sm ${
                              selectedBrand === brand.name ? "text-teal-700" : "text-gray-900"
                            }`}
                          >
                            {brand.name}
                          </h3>
                          <p className="mb-2 line-clamp-1 text-xs text-gray-600">
                            {brand.description}
                          </p>
                          <Badge variant="secondary" className="bg-teal-100 text-xs text-teal-700">
                            {brandProductCount} products
                          </Badge>
                        </div>
                      </div>
                    </CarouselItem>
                  );
                })}
              </CarouselContent>
              <CarouselPrevious className="-left-12 z-50 border-2 border-gray-200 bg-white shadow-lg hover:scale-110 hover:bg-white" />
              <CarouselNext className="-right-12 z-50 border-2 border-gray-200 bg-white shadow-lg hover:scale-110 hover:bg-white" />
            </Carousel>
          </div>

          {selectedBrand ? (
            <div className="mt-6 text-center">
              <Button
                variant="outline"
                onClick={() => setSelectedBrand(null)}
                className="border-teal-500 text-teal-700 hover:bg-teal-50"
              >
                <X className="mr-2 h-4 w-4" />
                Clear Brand Filter
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      <section id="products-section">
        <CatalogBrowseLayout
          sidebar={
            <CatalogFilterSidebar>
              <FilterSection />
            </CatalogFilterSidebar>
          }
        >
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row">
              <CatalogSearchBar
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Search products by name or category..."
              />

              <div className="flex gap-3">
                <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" className="border-gray-300 px-4 lg:hidden">
                      <Filter className="mr-2 h-4 w-4" />
                      Filters
                      {hasActiveFilters ? (
                        <Badge className="ml-2">
                          {
                            [selectedCategory, selectedSubcategory, selectedType, searchTerm].filter(
                              Boolean,
                            ).length
                          }
                        </Badge>
                      ) : null}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-80 overflow-y-auto">
                    <SheetHeader>
                      <SheetTitle>Filters</SheetTitle>
                      <SheetDescription>
                        Filter products by category, subcategory, and type
                      </SheetDescription>
                    </SheetHeader>
                    <div className="mt-6">
                      <FilterSection />
                    </div>
                  </SheetContent>
                </Sheet>

                <CatalogSortSelect
                  value={sortBy}
                  onChange={(value) => setSortBy(value as CatalogSortKey)}
                  options={SORT_OPTIONS}
                />
                <CatalogViewToggle value={viewMode} onChange={setViewMode} />
              </div>
            </div>

            {hasActiveFilters ? (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-200 pt-4">
                {selectedCategory ? (
                  <Badge variant="secondary" className="bg-teal-100 text-teal-700 hover:bg-teal-200">
                    Category:{" "}
                    {categoryStructures.find((c) => c.value === selectedCategory)?.label}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setSelectedSubcategory(null);
                        setSelectedType(null);
                      }}
                      className="ml-2"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
                {selectedSubcategory ? (
                  <Badge variant="secondary" className="bg-teal-100 text-teal-700 hover:bg-teal-200">
                    Subcategory: {selectedSubcategory}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubcategory(null);
                        setSelectedType(null);
                      }}
                      className="ml-2"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
                {selectedType ? (
                  <Badge variant="secondary" className="bg-teal-100 text-teal-700 hover:bg-teal-200">
                    Type: {selectedType}
                    <button type="button" onClick={() => setSelectedType(null)} className="ml-2">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : null}
              </div>
            ) : null}
          </div>

          {sponsoredFeatured.length > 0 ? (
            <MarketplaceSponsoredCarousel
              title="Featured products"
              items={sponsoredFeatured}
              placement="homepage"
              apiBase={apiBase}
            />
          ) : null}

          {sponsoredCategory.length > 0 ? (
            <MarketplaceSponsoredCarousel
              title="Promoted in this category"
              items={sponsoredCategory}
              placement="category"
              apiBase={apiBase}
            />
          ) : null}

          {searchTerm && sponsoredSearch.length > 0 ? (
            <MarketplaceSponsoredCarousel
              title="Sponsored search results"
              items={sponsoredSearch}
              placement="search"
              apiBase={apiBase}
            />
          ) : null}

          <div className="flex items-center justify-between">
            <p className="text-gray-600">
              {isLoading ? "Loading..." : `${boostedProducts.length} products found`}
            </p>
          </div>

          {isLoading ? (
            <CatalogProductGrid viewMode={viewMode}>
              {[...Array(8)].map((_, index) => (
                <Card key={index} className="p-4">
                  <Skeleton className="mb-4 h-48 w-full" />
                  <Skeleton className="mb-2 h-6 w-3/4" />
                  <Skeleton className="mb-4 h-4 w-full" />
                  <Skeleton className="h-10 w-full" />
                </Card>
              ))}
            </CatalogProductGrid>
          ) : filteredAndSortedProducts.length === 0 ? (
            <Card className="border-gray-200 p-12 text-center">
              <Package className="mx-auto mb-4 h-16 w-16 text-gray-300" />
              <h3 className="mb-2 text-xl text-gray-900">No products found</h3>
              <p className="mb-4 text-gray-600">Try adjusting your filters or search terms</p>
              {hasActiveFilters ? (
                <Button onClick={clearFilters} variant="outline">
                  Clear All Filters
                </Button>
              ) : null}
            </Card>
          ) : (
            <CatalogProductGrid viewMode={viewMode}>
              {paginatedProducts.map((product) => (
                <MarketplaceCatalogProductCard
                  key={product.id}
                  product={product}
                  viewMode={viewMode}
                  sponsoredLabel={sponsoredLabelsByListingId.get(product.id)}
                  onNavigate={() => handleProductClick(product.id)}
                />
              ))}
            </CatalogProductGrid>
          )}

          {!isLoading ? (
            <CatalogPagination
              currentPage={currentPage}
              totalPages={totalPages}
              itemsPerPage={itemsPerPage}
              totalItems={boostedProducts.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={setItemsPerPage}
            />
          ) : null}
        </CatalogBrowseLayout>
      </section>
    </div>
  );
}
