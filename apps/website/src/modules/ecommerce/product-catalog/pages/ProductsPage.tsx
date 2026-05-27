import { useState, useEffect, useMemo } from "react";
import { Package, ChevronRight, ChevronDown, X, ShoppingCart, Filter, Star, TruckIcon, Shield } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { ImageWithFallback } from "@/components/figma/ImageWithFallback";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useNavigate } from "react-router-dom";
import pharmacistImage from "figma:asset/5ba0ef4c637a2db822b60687614e340f98ac64af.png";
import {
  type CatalogProduct,
  CATALOG_COMPLIANCE_FIXTURES,
  normalizeCatalogProduct,
} from "../catalogCompliance";
import { CatalogProductCard } from "../components/CatalogProductCard";
import { MOCK_PUBLIC_CATALOG_PRODUCTS } from "../mockPublicCatalogProducts.ts";
import { fetchPublicMarketplaceListings } from "../publicMarketplaceListings.ts";
import { fetchPublicMarketplaceListings } from "../publicMarketplaceListings.ts";
import {
  countCatalogProductsMatching,
  filterAndSortCatalogProducts,
  paginateCatalogProducts,
  type CatalogSortKey,
} from "../productCatalogBrowseLogic";

const SORT_OPTIONS: CatalogSortOption[] = [
  { value: "newest", label: "Newest First" },
  { value: "name", label: "Name (A-Z)" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "popular", label: "Most Popular" },
];

type Product = CatalogProduct & { subcategory: string };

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

const ITEMS_PER_PAGE = 12;

// Featured Brands (paid advertisements)
const FEATURED_BRANDS: Brand[] = [
  {
    id: "1",
    name: "DermaHealth",
    logo: "https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=200&h=100&fit=crop",
    description: "Premium skincare solutions",
    featured: true
  },
  {
    id: "2",
    name: "VitaPlus",
    logo: "https://images.unsplash.com/photo-1607013407627-6ee7b4bb8af1?w=200&h=100&fit=crop",
    description: "Complete vitamin supplements",
    featured: true
  },
  {
    id: "3",
    name: "Apple",
    logo: "https://images.unsplash.com/photo-1611651338412-8403fa6e3599?w=200&h=100&fit=crop",
    description: "Advanced health technology",
    featured: true
  },
  {
    id: "4",
    name: "Fitbit",
    logo: "https://images.unsplash.com/photo-1611532736597-de2d4265fba3?w=200&h=100&fit=crop",
    description: "Fitness tracking devices",
    featured: true
  },
  {
    id: "5",
    name: "Garmin",
    logo: "https://images.unsplash.com/photo-1608528421876-6c96d8fa3480?w=200&h=100&fit=crop",
    description: "Sports & wellness watches",
    featured: true
  },
  {
    id: "6",
    name: "PharmaCare",
    logo: "https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=200&h=100&fit=crop",
    description: "Trusted pharmaceutical brand",
    featured: true
  },
  {
    id: "7",
    name: "NutriLife",
    logo: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=200&h=100&fit=crop",
    description: "Natural health supplements",
    featured: true
  },
  {
    id: "8",
    name: "BabyFirst",
    logo: "https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=200&h=100&fit=crop",
    description: "Premium baby care products",
    featured: true
  },
  {
    id: "9",
    name: "Samsung",
    logo: "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=200&h=100&fit=crop",
    description: "Smart health wearables",
    featured: true
  },
  {
    id: "10",
    name: "Omron",
    logo: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=200&h=100&fit=crop",
    description: "Medical monitoring devices",
    featured: true
  },
  {
    id: "11",
    name: "L'Oréal",
    logo: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=200&h=100&fit=crop",
    description: "Beauty & skincare leader",
    featured: true
  },
  {
    id: "12",
    name: "Neutrogena",
    logo: "https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=200&h=100&fit=crop",
    description: "Dermatologist recommended",
    featured: true
  }
];

export function ProductsPage() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [sortBy, setSortBy] = useState<CatalogSortKey>("newest");
  const [viewMode, setViewMode] = useState<CatalogViewMode>("grid");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [userRole, setUserRole] = useState<string | null>(null); // Mock user role - replace with actual auth
  const [brandCarouselIndex, setBrandCarouselIndex] = useState(0);

  // Mock products data
  const [allProducts, setAllProducts] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const liveListings = await fetchPublicMarketplaceListings();
      if (cancelled) return;
      setAllProducts(
        [
          ...liveListings,
          ...MOCK_PUBLIC_CATALOG_PRODUCTS,
          ...CATALOG_COMPLIANCE_FIXTURES,
        ].map((p) => normalizeCatalogProduct(p as Product) as Product),
      );
      setUserRole("patient");
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Category structure matching Header.tsx
  const categoryStructures: CategoryStructure[] = [
    {
      value: "parapharmacy",
      label: "Parapharmacy",
      icon: "🧴",
      subcategories: [
        {
          title: "Skincare",
          items: ["Face Care", "Body Care", "Sun Protection", "Anti-Aging"]
        },
        {
          title: "Vitamins & Supplements",
          items: ["Multivitamins", "Vitamin D", "Omega-3", "Probiotics"]
        },
        {
          title: "Baby Care",
          items: ["Diapers", "Baby Food", "Baby Hygiene", "Baby Safety"]
        },
        {
          title: "First Aid",
          items: ["Bandages", "Antiseptics", "Pain Relief", "Wound Care"]
        }
      ]
    },
    {
      value: "wearables",
      label: "Wearables",
      icon: "⌚",
      subcategories: [
        {
          title: "Smart Watches",
          items: ["Apple Watch", "Fitbit", "Samsung Galaxy Watch", "Garmin"]
        },
        {
          title: "Health Monitors",
          items: ["Blood Pressure", "Glucose Monitors", "Heart Rate", "Sleep Trackers"]
        },
        {
          title: "Fitness Trackers",
          items: ["Activity Bands", "Step Counters", "Calorie Trackers", "Sports Watches"]
        },
        {
          title: "Medical Devices",
          items: ["Schiller", "Kligo", "Connected Scales", "Smart Thermometers"]
        }
      ]
    }
  ];

  // Only add pharmacy if user is pharmacist
  if (userRole === "pharmacist") {
    categoryStructures.push({
      value: "pharmacy",
      label: "Pharmacy",
      icon: "💊",
      subcategories: [
        {
          title: "Prescription Medications",
          items: ["Antibiotics", "Pain Management", "Cardiovascular", "Diabetes"]
        },
        {
          title: "Allergy Relief",
          items: ["Antihistamines", "Nasal Sprays", "Eye Drops", "Allergy Medication"]
        },
        {
          title: "Chronic Care",
          items: ["Blood Pressure", "Cholesterol", "Asthma", "Thyroid"]
        },
        {
          title: "Specialty Medications",
          items: ["Oncology", "Immunology", "Neurology", "Rare Diseases"]
        }
      ]
    });
  }

  // Get product counts for each category/subcategory/type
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
    [allProducts, searchTerm, selectedCategory, selectedSubcategory, selectedType, selectedBrand, sortBy],
  );

  const clearFilters = () => {
    setSelectedCategory(null);
    setSelectedSubcategory(null);
    setSelectedType(null);
    setSearchTerm("");
  };

  const hasActiveFilters = selectedCategory || selectedSubcategory || selectedType || searchTerm;

  const { pageItems: paginatedProducts, totalPages } = paginateCatalogProducts(
    filteredAndSortedProducts,
    currentPage,
    itemsPerPage,
  );

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory, selectedSubcategory, selectedType, selectedBrand, itemsPerPage]);

  const handleProductClick = (productId: string) => {
    // Find the index of the clicked product in the filtered and sorted list
    const productIndex = filteredAndSortedProducts.findIndex(p => p.id === productId);
    
    // Navigate with state containing the product list, index, and sort order
    navigate(`/products/${productId}?sort=${sortBy}`, {
      state: {
        products: filteredAndSortedProducts.map(p => ({ id: p.id, name: p.name, image: p.image })),
        currentIndex: productIndex,
        sortOrder: sortBy,
        filters: {
          category: selectedCategory,
          subcategory: selectedSubcategory,
          type: selectedType,
          brand: selectedBrand,
          searchTerm: searchTerm
        }
      }
    });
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
      {/* Categories with Subcategories */}
      <div>
        <h3 className="text-lg text-gray-900 mb-4">Categories</h3>
        <div className="space-y-2">
          {categoryStructures.map((category) => {
            const isExpanded = expandedCategories.has(category.value);
            const categoryCount = getProductCount(category.value);
            
            return (
              <div key={category.value} className="space-y-1">
                {/* Category Header */}
                <button
                  onClick={() => toggleCategory(category.value)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all ${
                    selectedCategory === category.value && !selectedSubcategory
                      ? "bg-gradient-to-r from-teal-50 to-cyan-50 border-2 border-teal-500"
                      : "bg-white border border-gray-200 hover:border-teal-300 hover:bg-teal-50"
                  }`}
                >
                  <span className="text-2xl">{category.icon}</span>
                  <span className={`text-sm flex-1 text-left ${selectedCategory === category.value && !selectedSubcategory ? "text-teal-700" : "text-gray-700"}`}>
                    {category.label}
                  </span>
                  <Badge variant="secondary" className="bg-gray-200 text-gray-700 text-xs">
                    {categoryCount}
                  </Badge>
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-gray-500" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-gray-500" />
                  )}
                </button>

                {/* Subcategories */}
                {isExpanded && (
                  <div className="ml-4 space-y-1 mt-1">
                    {category.subcategories.map((subcat) => {
                      const subcatCount = getProductCount(category.value, subcat.title);
                      const isSubcatExpanded = selectedSubcategory === subcat.title;
                      
                      return (
                        <div key={subcat.title} className="space-y-1">
                          {/* Subcategory */}
                          <button
                            onClick={() => {
                              setSelectedCategory(category.value);
                              setSelectedSubcategory(selectedSubcategory === subcat.title ? null : subcat.title);
                              setSelectedType(null);
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-lg text-sm transition-all ${
                              selectedSubcategory === subcat.title
                                ? "bg-teal-100 text-teal-700 border border-teal-500"
                                : "hover:bg-gray-100 text-gray-700"
                            }`}
                          >
                            <span>{subcat.title}</span>
                            <Badge variant="secondary" className="bg-gray-200 text-gray-700 text-xs">
                              {subcatCount}
                            </Badge>
                          </button>

                          {/* Product Types */}
                          {isSubcatExpanded && (
                            <div className="ml-4 space-y-1">
                              {subcat.items.map((item) => {
                                const typeCount = getProductCount(category.value, subcat.title, item);
                                
                                return (
                                  <button
                                    key={item}
                                    onClick={() => {
                                      setSelectedCategory(category.value);
                                      setSelectedSubcategory(subcat.title);
                                      setSelectedType(selectedType === item ? null : item);
                                    }}
                                    className={`w-full flex items-center justify-between p-2 rounded-lg text-xs transition-all ${
                                      selectedType === item
                                        ? "bg-teal-50 text-teal-700 border border-teal-300"
                                        : "hover:bg-gray-50 text-gray-600"
                                    }`}
                                  >
                                    <span>{item}</span>
                                    <Badge variant="secondary" className="bg-gray-100 text-gray-600 text-xs">
                                      {typeCount}
                                    </Badge>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Clear Filters */}
      {hasActiveFilters && (
        <Button
          variant="outline"
          onClick={clearFilters}
          className="w-full border-gray-300 hover:bg-gray-50"
        >
          <X className="w-4 h-4 mr-2" />
          Clear All Filters
        </Button>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50">
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-teal-600 to-cyan-600 text-white py-20">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Left Content */}
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm px-4 py-2 rounded-full mb-2">
                <Package className="w-4 h-4" />
                <span className="text-sm">All Products</span>
              </div>
              
              <h1 className="text-4xl sm:text-5xl lg:text-6xl">
                Pharmacy & Wellness Products
              </h1>
              
              <p className="text-xl text-teal-50">
                Discover our complete range of pharmaceutical and parapharmaceutical products, delivered to your door
              </p>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-4 pt-4">
                <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/20">
                  <div className="text-3xl mb-1">1000+</div>
                  <div className="text-sm text-teal-100">Products</div>
                </div>
                <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/20">
                  <div className="text-3xl mb-1">24/7</div>
                  <div className="text-sm text-teal-100">Availability</div>
                </div>
                <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/20">
                  <div className="text-3xl mb-1">Fast</div>
                  <div className="text-sm text-teal-100">Delivery</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-4 pt-2">
                <Button 
                  className="bg-white text-teal-600 hover:bg-teal-50 px-8 py-6 rounded-xl shadow-lg"
                  onClick={() => document.querySelector('#products-section')?.scrollIntoView({ behavior: 'smooth' })}
                >
                  <Package className="w-5 h-5 mr-2" />
                  Browse All Products
                </Button>
                <Button 
                  variant="outline"
                  className="bg-transparent border-2 border-white text-white hover:bg-white/10 px-8 py-6 rounded-xl"
                  onClick={() => {
                    const openCartEvent = new CustomEvent('openCart');
                    window.dispatchEvent(openCartEvent);
                  }}
                >
                  <ShoppingCart className="w-5 h-5 mr-2" />
                  View Cart
                </Button>
              </div>
            </div>

            {/* Right Image */}
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src={pharmacistImage}
                  alt="Mediloop Pharmacist"
                  className="w-full h-auto"
                />
              </div>
              
              {/* Floating Stats Cards */}
              <div className="absolute -top-6 -left-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center">
                    <Star className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Top Quality</div>
                    <div className="text-xs text-gray-500">Certified products</div>
                  </div>
                </div>
              </div>

              <div className="absolute -bottom-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-cyan-100 flex items-center justify-center">
                    <TruckIcon className="w-6 h-6 text-cyan-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Fast Delivery</div>
                    <div className="text-xs text-gray-500">Same-day available</div>
                  </div>
                </div>
              </div>

              <div className="absolute top-1/2 -right-6 transform -translate-y-1/2 bg-white p-4 rounded-2xl shadow-xl hidden xl:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                    <Shield className="w-6 h-6 text-green-600" />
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

      {/* Featured Brands Advertisement Section */}
      <section className="bg-white border-y border-gray-200 py-12">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-8">
            <h2 className="text-3xl text-gray-900 mb-2">Featured Brands</h2>
            <p className="text-gray-600">Trusted partners in your health journey</p>
          </div>
          
          {/* Brands Carousel */}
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
                  const brandProductCount = allProducts.filter(p => p.brand === brand.name).length;
                  
                  return (
                    <CarouselItem key={brand.id} className="pl-2 md:pl-4 basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4">
                      <div
                        className={`p-4 sm:p-6 hover:shadow-lg transition-all duration-300 cursor-pointer border-2 group bg-white rounded-lg ${
                          selectedBrand === brand.name 
                            ? "border-teal-500 bg-teal-50" 
                            : "border-gray-200 hover:border-teal-300"
                        }`}
                        onClick={() => {
                          if (selectedBrand === brand.name) {
                            setSelectedBrand(null);
                          } else {
                            setSelectedBrand(brand.name);
                            // Scroll to products section
                            document.querySelector('#products-section')?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                      >
                        <div className="aspect-[4/3] bg-gradient-to-br from-gray-100 to-gray-200 rounded-lg overflow-hidden mb-3">
                          <ImageWithFallback
                            src={brand.logo}
                            alt={brand.name}
                            className="w-full h-full object-contain p-4 group-hover:scale-110 transition-transform duration-300"
                          />
                        </div>
                        <div className="text-center">
                          <h3 className={`text-xs sm:text-sm mb-1 ${selectedBrand === brand.name ? "text-teal-700" : "text-gray-900"}`}>
                            {brand.name}
                          </h3>
                          <p className="text-xs text-gray-600 mb-2 line-clamp-1">{brand.description}</p>
                          <Badge variant="secondary" className="bg-teal-100 text-teal-700 text-xs">
                            {brandProductCount} products
                          </Badge>
                        </div>
                      </div>
                    </CarouselItem>
                  );
                })}
              </CarouselContent>
              <CarouselPrevious className="-left-12 bg-white hover:bg-white shadow-lg border-2 border-gray-200 z-50 hover:scale-110" />
              <CarouselNext className="-right-12 bg-white hover:bg-white shadow-lg border-2 border-gray-200 z-50 hover:scale-110" />
            </Carousel>
          </div>

          {selectedBrand && (
            <div className="text-center mt-6">
              <Button
                variant="outline"
                onClick={() => setSelectedBrand(null)}
                className="border-teal-500 text-teal-700 hover:bg-teal-50"
              >
                <X className="w-4 h-4 mr-2" />
                Clear Brand Filter
              </Button>
            </div>
          )}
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
                      <Badge className="ml-2 bg-teal-600">
                        {[selectedCategory, selectedSubcategory, selectedType, searchTerm].filter(Boolean).length}
                      </Badge>
                    ) : null}
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-80 overflow-y-auto">
                  <SheetHeader>
                    <SheetTitle>Filters</SheetTitle>
                    <SheetDescription>Filter products by category, subcategory, and type</SheetDescription>
                  </SheetHeader>
                  <div className="mt-6">
                    <FilterSection />
                  </div>
                </SheetContent>
              </Sheet>

              <CatalogSortSelect value={sortBy} onChange={(value) => setSortBy(value as CatalogSortKey)} options={SORT_OPTIONS} />
              <CatalogViewToggle value={viewMode} onChange={setViewMode} />
            </div>
          </div>

          {hasActiveFilters ? (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-200 pt-4">
              {selectedCategory ? (
                <Badge variant="secondary" className="bg-teal-100 text-teal-700 hover:bg-teal-200">
                  Category: {categoryStructures.find((c) => c.value === selectedCategory)?.label}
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

        <div className="flex items-center justify-between">
          <p className="text-gray-600">
            {isLoading ? "Loading..." : `${filteredAndSortedProducts.length} products found`}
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
              <CatalogProductCard
                key={product.id}
                product={product}
                viewMode={viewMode}
                onClick={() => handleProductClick(product.id)}
              />
            ))}
          </CatalogProductGrid>
        )}

        {!isLoading ? (
          <CatalogPagination
            currentPage={currentPage}
            totalPages={totalPages}
            itemsPerPage={itemsPerPage}
            totalItems={filteredAndSortedProducts.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={setItemsPerPage}
          />
        ) : null}
      </CatalogBrowseLayout>
      </section>
    </div>
  );
}

