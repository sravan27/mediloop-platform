import { useState, useEffect, useMemo } from "react";
import { Search, Package, SlidersHorizontal, ChevronRight, ChevronDown, Grid, List, X, ShoppingCart, Heart, ChevronLeft, ChevronRight as ChevronRightIcon, Filter, Star, TruckIcon, Shield, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { AddToListDialog } from "../components/AddToListDialog";
import { useLists } from "../../cart/ListsContext";
import { useCart } from "../../cart/CartContext";
import pharmacistImage from "figma:asset/5ba0ef4c637a2db822b60687614e340f98ac64af.png";

// Mock product type
interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  subcategory: string;
  type: string;
  brand: string;
  stock: number;
  prescription_required?: boolean;
  createdAt?: Date;
}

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

// Mock product data - Updated with subcategories and brands
const MOCK_PRODUCTS: Product[] = [
  {
    id: "1",
    name: "Face Moisturizer",
    description: "Daily hydrating face cream with hyaluronic acid",
    price: 29.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400",
    category: "parapharmacy",
    subcategory: "Skincare",
    type: "Face Care",
    brand: "DermaHealth",
    stock: 45,
    prescription_required: false,
    createdAt: new Date('2024-03-15')
  },
  {
    id: "2",
    name: "Multivitamin Complex",
    description: "Complete daily vitamin supplement",
    price: 19.99,
    image: "https://images.unsplash.com/photo-1550572017-edd951aa8f72?w=400",
    category: "parapharmacy",
    subcategory: "Vitamins & Supplements",
    type: "Multivitamins",
    brand: "VitaPlus",
    stock: 120,
    prescription_required: false,
    createdAt: new Date('2024-03-10')
  },
  {
    id: "3",
    name: "Hand Sanitizer",
    description: "Antibacterial hand sanitizer gel",
    price: 5.99,
    image: "https://images.unsplash.com/photo-1584744982491-665216d95f8b?w=400",
    category: "parapharmacy",
    subcategory: "Baby Care",
    type: "Baby Hygiene",
    brand: "DermaHealth",
    stock: 8,
    prescription_required: false,
    createdAt: new Date('2024-02-20')
  },
  {
    id: "4",
    name: "Bandages Pack",
    description: "Assorted sizes wound bandages",
    price: 7.99,
    image: "https://images.unsplash.com/photo-1603398938378-e54eab446dde?w=400",
    category: "parapharmacy",
    subcategory: "First Aid",
    type: "Bandages",
    brand: "DermaHealth",
    stock: 35,
    prescription_required: false,
    createdAt: new Date('2024-03-01')
  },
  {
    id: "5",
    name: "Throat Lozenges",
    description: "Soothing throat relief",
    price: 6.99,
    image: "https://images.unsplash.com/photo-1587854692152-cbe660dbde88?w=400",
    category: "parapharmacy",
    subcategory: "First Aid",
    type: "Pain Relief",
    brand: "DermaHealth",
    stock: 52,
    prescription_required: false,
    createdAt: new Date('2024-02-15')
  },
  {
    id: "6",
    name: "Magnesium Tablets",
    description: "Muscle and nerve support supplement",
    price: 16.99,
    image: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400",
    category: "parapharmacy",
    subcategory: "Vitamins & Supplements",
    type: "Omega-3",
    brand: "VitaPlus",
    stock: 78,
    prescription_required: false,
    createdAt: new Date('2024-03-12')
  },
  {
    id: "7",
    name: "Vitamin D3 Drops",
    description: "Bone health vitamin supplement",
    price: 21.99,
    image: "https://images.unsplash.com/photo-1550572017-edd951aa8f72?w=400",
    category: "parapharmacy",
    subcategory: "Vitamins & Supplements",
    type: "Vitamin D",
    brand: "VitaPlus",
    stock: 42,
    prescription_required: false,
    createdAt: new Date('2024-03-18')
  },
  {
    id: "8",
    name: "First Aid Kit",
    description: "Complete emergency first aid kit",
    price: 34.99,
    image: "https://images.unsplash.com/photo-1603398938378-e54eab446dde?w=400",
    category: "parapharmacy",
    subcategory: "First Aid",
    type: "Wound Care",
    brand: "DermaHealth",
    stock: 18,
    prescription_required: false,
    createdAt: new Date('2024-01-25')
  },
  {
    id: "9",
    name: "Vitamin C 1000mg",
    description: "Immune system support supplement",
    price: 15.99,
    image: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400",
    category: "parapharmacy",
    subcategory: "Vitamins & Supplements",
    type: "Probiotics",
    brand: "VitaPlus",
    stock: 95,
    prescription_required: false,
    createdAt: new Date('2024-03-20')
  },
  {
    id: "10",
    name: "Sunscreen SPF 50",
    description: "High protection sun cream",
    price: 24.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400",
    category: "parapharmacy",
    subcategory: "Skincare",
    type: "Sun Protection",
    brand: "DermaHealth",
    stock: 67,
    prescription_required: false,
    createdAt: new Date('2024-03-05')
  },
  {
    id: "11",
    name: "Anti-Aging Serum",
    description: "Advanced anti-aging formula",
    price: 49.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400",
    category: "parapharmacy",
    subcategory: "Skincare",
    type: "Anti-Aging",
    brand: "DermaHealth",
    stock: 31,
    prescription_required: false,
    createdAt: new Date('2024-02-28')
  },
  {
    id: "12",
    name: "Body Lotion",
    description: "Moisturizing body cream",
    price: 18.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400",
    category: "parapharmacy",
    subcategory: "Skincare",
    type: "Body Care",
    brand: "DermaHealth",
    stock: 54,
    prescription_required: false,
    createdAt: new Date('2024-03-08')
  },
  {
    id: "13",
    name: "Apple Watch Series 9",
    description: "Advanced health tracking smartwatch",
    price: 399.99,
    image: "https://images.unsplash.com/photo-1434494878577-86c23bcb06b9?w=400",
    category: "wearables",
    subcategory: "Smart Watches",
    type: "Apple Watch",
    brand: "Apple",
    stock: 25,
    prescription_required: false,
    createdAt: new Date('2024-03-22')
  },
  {
    id: "14",
    name: "Fitbit Charge 6",
    description: "Fitness tracker with heart rate monitoring",
    price: 149.99,
    image: "https://images.unsplash.com/photo-1617043786394-f977fa12eddf?w=400",
    category: "wearables",
    subcategory: "Fitness Trackers",
    type: "Activity Bands",
    brand: "Fitbit",
    stock: 40,
    prescription_required: false,
    createdAt: new Date('2024-03-16')
  },
  {
    id: "15",
    name: "Blood Pressure Monitor",
    description: "Digital blood pressure monitor for home use",
    price: 89.99,
    image: "https://images.unsplash.com/photo-1584515933487-779824d29309?w=400",
    category: "wearables",
    subcategory: "Health Monitors",
    type: "Blood Pressure",
    brand: "Fitbit",
    stock: 30,
    prescription_required: false,
    createdAt: new Date('2024-03-14')
  },
  {
    id: "16",
    name: "Smart Thermometer",
    description: "Contactless infrared thermometer",
    price: 45.99,
    image: "https://images.unsplash.com/photo-1584515933487-779824d29309?w=400",
    category: "wearables",
    subcategory: "Medical Devices",
    type: "Smart Thermometers",
    brand: "Fitbit",
    stock: 55,
    prescription_required: false,
    createdAt: new Date('2024-03-11')
  },
  {
    id: "17",
    name: "Glucose Monitor",
    description: "Continuous glucose monitoring system",
    price: 129.99,
    image: "https://images.unsplash.com/photo-1584515933487-779824d29309?w=400",
    category: "wearables",
    subcategory: "Health Monitors",
    type: "Glucose Monitors",
    brand: "Fitbit",
    stock: 22,
    prescription_required: false,
    createdAt: new Date('2024-03-19')
  },
  {
    id: "18",
    name: "Garmin Forerunner",
    description: "Advanced sports watch for athletes",
    price: 299.99,
    image: "https://images.unsplash.com/photo-1434494878577-86c23bcb06b9?w=400",
    category: "wearables",
    subcategory: "Smart Watches",
    type: "Garmin",
    brand: "Garmin",
    stock: 18,
    prescription_required: false,
    createdAt: new Date('2024-03-21')
  },
  {
    id: "19",
    name: "Omega-3 Fish Oil",
    description: "High-quality omega-3 supplement for heart health",
    price: 24.99,
    image: "https://images.unsplash.com/photo-1550572017-edd951aa8f72?w=400",
    category: "parapharmacy",
    subcategory: "Vitamins & Supplements",
    type: "Omega-3",
    brand: "NutriLife",
    stock: 65,
    prescription_required: false,
    createdAt: new Date('2024-03-17')
  },
  {
    id: "20",
    name: "Probiotic Complex",
    description: "Advanced digestive health formula",
    price: 28.99,
    image: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400",
    category: "parapharmacy",
    subcategory: "Vitamins & Supplements",
    type: "Probiotics",
    brand: "NutriLife",
    stock: 48,
    prescription_required: false,
    createdAt: new Date('2024-03-13')
  },
  {
    id: "21",
    name: "Baby Diapers Size 3",
    description: "Ultra-soft diapers for sensitive skin",
    price: 32.99,
    image: "https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400",
    category: "parapharmacy",
    subcategory: "Baby Care",
    type: "Diapers",
    brand: "BabyFirst",
    stock: 75,
    prescription_required: false,
    createdAt: new Date('2024-03-09')
  },
  {
    id: "22",
    name: "Baby Wipes",
    description: "Gentle hypoallergenic baby wipes",
    price: 8.99,
    image: "https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400",
    category: "parapharmacy",
    subcategory: "Baby Care",
    type: "Baby Hygiene",
    brand: "BabyFirst",
    stock: 120,
    prescription_required: false,
    createdAt: new Date('2024-03-06')
  },
  {
    id: "23",
    name: "Samsung Galaxy Watch 6",
    description: "Smartwatch with comprehensive health tracking",
    price: 349.99,
    image: "https://images.unsplash.com/photo-1579586337278-3befd40fd17a?w=400",
    category: "wearables",
    subcategory: "Smart Watches",
    type: "Samsung Galaxy Watch",
    brand: "Samsung",
    stock: 20,
    prescription_required: false,
    createdAt: new Date('2024-03-23')
  },
  {
    id: "24",
    name: "Omron Blood Pressure Monitor",
    description: "Clinically accurate automatic blood pressure monitor",
    price: 79.99,
    image: "https://images.unsplash.com/photo-1584515933487-779824d29309?w=400",
    category: "wearables",
    subcategory: "Health Monitors",
    type: "Blood Pressure",
    brand: "Omron",
    stock: 35,
    prescription_required: false,
    createdAt: new Date('2024-03-15')
  },
  {
    id: "25",
    name: "Omron Nebulizer",
    description: "Compact mesh nebulizer for respiratory care",
    price: 119.99,
    image: "https://images.unsplash.com/photo-1584515933487-779824d29309?w=400",
    category: "wearables",
    subcategory: "Medical Devices",
    type: "Schiller",
    brand: "Omron",
    stock: 28,
    prescription_required: false,
    createdAt: new Date('2024-03-12')
  },
  {
    id: "26",
    name: "Revitalift Night Cream",
    description: "Anti-aging night cream with retinol",
    price: 38.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400",
    category: "parapharmacy",
    subcategory: "Skincare",
    type: "Anti-Aging",
    brand: "L'Oréal",
    stock: 52,
    prescription_required: false,
    createdAt: new Date('2024-03-18')
  },
  {
    id: "27",
    name: "Hydra Genius Moisturizer",
    description: "Lightweight hydrating facial moisturizer",
    price: 26.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400",
    category: "parapharmacy",
    subcategory: "Skincare",
    type: "Face Care",
    brand: "L'Oréal",
    stock: 68,
    prescription_required: false,
    createdAt: new Date('2024-03-14')
  },
  {
    id: "28",
    name: "Neutrogena Hydro Boost",
    description: "Hydrating gel-cream with hyaluronic acid",
    price: 22.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400",
    category: "parapharmacy",
    subcategory: "Skincare",
    type: "Face Care",
    brand: "Neutrogena",
    stock: 85,
    prescription_required: false,
    createdAt: new Date('2024-03-20')
  },
  {
    id: "29",
    name: "Neutrogena Ultra Sheer SPF 70",
    description: "Dry-touch sunscreen for daily protection",
    price: 19.99,
    image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400",
    category: "parapharmacy",
    subcategory: "Skincare",
    type: "Sun Protection",
    brand: "Neutrogena",
    stock: 92,
    prescription_required: false,
    createdAt: new Date('2024-03-16')
  },
  {
    id: "30",
    name: "PharmaCare Pain Relief",
    description: "Effective pain relief tablets",
    price: 12.99,
    image: "https://images.unsplash.com/photo-1587854692152-cbe660dbde88?w=400",
    category: "parapharmacy",
    subcategory: "First Aid",
    type: "Pain Relief",
    brand: "PharmaCare",
    stock: 110,
    prescription_required: false,
    createdAt: new Date('2024-03-11')
  },
  {
    id: "31",
    name: "PharmaCare Antiseptic Spray",
    description: "Fast-acting antiseptic wound spray",
    price: 9.99,
    image: "https://images.unsplash.com/photo-1603398938378-e54eab446dde?w=400",
    category: "parapharmacy",
    subcategory: "First Aid",
    type: "Antiseptics",
    brand: "PharmaCare",
    stock: 76,
    prescription_required: false,
    createdAt: new Date('2024-03-07')
  },
  {
    id: "32",
    name: "NutriLife Collagen Peptides",
    description: "Hydrolyzed collagen for skin and joint health",
    price: 34.99,
    image: "https://images.unsplash.com/photo-1550572017-edd951aa8f72?w=400",
    category: "parapharmacy",
    subcategory: "Vitamins & Supplements",
    type: "Multivitamins",
    brand: "NutriLife",
    stock: 41,
    prescription_required: false,
    createdAt: new Date('2024-03-19')
  },
  {
    id: "33",
    name: "BabyFirst Organic Formula",
    description: "Organic infant formula for sensitive tummies",
    price: 42.99,
    image: "https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400",
    category: "parapharmacy",
    subcategory: "Baby Care",
    type: "Baby Food",
    brand: "BabyFirst",
    stock: 58,
    prescription_required: false,
    createdAt: new Date('2024-03-10')
  }
];

export function ProductsPage() {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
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
    // Simulate loading
    setTimeout(() => {
      setIsLoading(false);
      setAllProducts(MOCK_PRODUCTS);
      // Mock: Set user role (replace with actual auth check)
      setUserRole("patient"); // Change to "pharmacist" to see pharmacy category
    }, 1000);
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
  const getProductCount = (category?: string, subcategory?: string, type?: string) => {
    return allProducts.filter(p => {
      if (category && p.category !== category) return false;
      if (subcategory && p.subcategory !== subcategory) return false;
      if (type && p.type !== type) return false;
      return true;
    }).length;
  };

  // Filtered and sorted products
  const filteredAndSortedProducts = useMemo(() => {
    let filtered = [...allProducts];

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(product =>
        product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.subcategory.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.type.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Apply category filter
    if (selectedCategory) {
      filtered = filtered.filter(product => product.category === selectedCategory);
    }

    // Apply subcategory filter
    if (selectedSubcategory) {
      filtered = filtered.filter(product => product.subcategory === selectedSubcategory);
    }

    // Apply type filter
    if (selectedType) {
      filtered = filtered.filter(product => product.type === selectedType);
    }

    // Apply brand filter
    if (selectedBrand) {
      filtered = filtered.filter(product => product.brand === selectedBrand);
    }

    // Apply sorting
    switch (sortBy) {
      case "name":
        filtered.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "price-asc":
        filtered.sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        filtered.sort((a, b) => b.price - a.price);
        break;
      case "popular":
        filtered.sort((a, b) => b.stock - a.stock);
        break;
      case "newest":
      default:
        filtered.sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
        break;
    }

    return filtered;
  }, [allProducts, searchTerm, selectedCategory, selectedSubcategory, selectedType, selectedBrand, sortBy]);

  const clearFilters = () => {
    setSelectedCategory(null);
    setSelectedSubcategory(null);
    setSelectedType(null);
    setSearchTerm("");
  };

  const hasActiveFilters = selectedCategory || selectedSubcategory || selectedType || searchTerm;

  // Pagination logic
  const totalPages = Math.ceil(filteredAndSortedProducts.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedProducts = filteredAndSortedProducts.slice(startIndex, endIndex);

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

      {/* Main Content */}
      <section id="products-section" className="max-w-7xl mx-auto px-6 lg:px-8 py-12">
        <div className="flex gap-8">
          {/* Desktop Filters Sidebar */}
          <aside className="hidden lg:block w-72 flex-shrink-0">
            <div className="sticky top-24 space-y-6">
              <Card className="p-6 border-gray-200 shadow-sm">
                <div className="flex items-center gap-2 mb-6">
                  <SlidersHorizontal className="w-5 h-5 text-teal-600" />
                  <h2 className="text-xl text-gray-900">Filters</h2>
                </div>
                <FilterSection />
              </Card>
            </div>
          </aside>

          {/* Products Section */}
          <div className="flex-1 space-y-6">
            {/* Search and Controls Bar */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <div className="flex flex-col lg:flex-row gap-4">
                {/* Search Bar */}
                <div className="flex-1 relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <Input
                    placeholder="Search products by name or category..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-12 pr-4 h-12 text-base border-gray-300 rounded-xl focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {/* Controls */}
                <div className="flex gap-3">
                  {/* Mobile Filter Button */}
                  <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                    <SheetTrigger asChild>
                      <Button variant="outline" className="lg:hidden border-gray-300 px-4">
                        <Filter className="w-4 h-4 mr-2" />
                        Filters
                        {hasActiveFilters && (
                          <Badge className="ml-2 bg-teal-600">
                            {[selectedCategory, selectedSubcategory, selectedType, searchTerm].filter(Boolean).length}
                          </Badge>
                        )}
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

                  {/* Sort Dropdown */}
                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger className="w-[200px] border-gray-300" style={{ height: '48px' }}>
                      <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest First</SelectItem>
                      <SelectItem value="name">Name (A-Z)</SelectItem>
                      <SelectItem value="price-asc">Price: Low to High</SelectItem>
                      <SelectItem value="price-desc">Price: High to Low</SelectItem>
                      <SelectItem value="popular">Most Popular</SelectItem>
                    </SelectContent>
                  </Select>

                  {/* View Toggle */}
                  <div className="hidden sm:flex bg-gray-100 rounded-lg p-1 w-24">
                    <button
                      onClick={() => setViewMode("grid")}
                      className={`p-2 rounded flex-1 ${viewMode === "grid" ? "bg-white shadow-sm" : ""}`}
                    >
                      <Grid className={`w-4 h-4 mx-auto ${viewMode === "grid" ? "text-teal-600" : "text-gray-500"}`} />
                    </button>
                    <button
                      onClick={() => setViewMode("list")}
                      className={`p-2 rounded flex-1 ${viewMode === "list" ? "bg-white shadow-sm" : ""}`}
                    >
                      <List className={`w-4 h-4 mx-auto ${viewMode === "list" ? "text-teal-600" : "text-gray-500"}`} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Filters */}
              {hasActiveFilters && (
                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-gray-200">
                  {selectedCategory && (
                    <Badge variant="secondary" className="bg-teal-100 text-teal-700 hover:bg-teal-200">
                      Category: {categoryStructures.find(c => c.value === selectedCategory)?.label}
                      <button onClick={() => {
                        setSelectedCategory(null);
                        setSelectedSubcategory(null);
                        setSelectedType(null);
                      }} className="ml-2">
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  )}
                  {selectedSubcategory && (
                    <Badge variant="secondary" className="bg-teal-100 text-teal-700 hover:bg-teal-200">
                      Subcategory: {selectedSubcategory}
                      <button onClick={() => {
                        setSelectedSubcategory(null);
                        setSelectedType(null);
                      }} className="ml-2">
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  )}
                  {selectedType && (
                    <Badge variant="secondary" className="bg-teal-100 text-teal-700 hover:bg-teal-200">
                      Type: {selectedType}
                      <button onClick={() => setSelectedType(null)} className="ml-2">
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  )}
                </div>
              )}
            </div>

            {/* Results Count */}
            <div className="flex items-center justify-between">
              <p className="text-gray-600">
                {isLoading ? "Loading..." : `${filteredAndSortedProducts.length} products found`}
              </p>
            </div>

            {/* Product Grid/List */}
            {isLoading ? (
              <div className={`grid ${viewMode === "grid" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-1"} gap-6`}>
                {[...Array(8)].map((_, i) => (
                  <Card key={i} className="p-4">
                    <Skeleton className="w-full h-48 mb-4" />
                    <Skeleton className="h-6 w-3/4 mb-2" />
                    <Skeleton className="h-4 w-full mb-4" />
                    <Skeleton className="h-10 w-full" />
                  </Card>
                ))}
              </div>
            ) : filteredAndSortedProducts.length === 0 ? (
              <Card className="p-12 text-center border-gray-200">
                <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl text-gray-900 mb-2">No products found</h3>
                <p className="text-gray-600 mb-4">
                  Try adjusting your filters or search terms
                </p>
                {hasActiveFilters && (
                  <Button onClick={clearFilters} variant="outline">
                    Clear All Filters
                  </Button>
                )}
              </Card>
            ) : (
              <div className={`grid ${viewMode === "grid" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-1"} gap-6`}>
                {paginatedProducts.map((product) => (
                  <ProductCard 
                    key={product.id} 
                    product={product} 
                    viewMode={viewMode}
                    onClick={() => handleProductClick(product.id)}
                  />
                ))}
              </div>
            )}

            {/* Pagination */}
            {!isLoading && filteredAndSortedProducts.length > 10 && (
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-8 border-t border-gray-200">
                {/* Items per page selector */}
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-600">Show:</span>
                  <Select value={itemsPerPage.toString()} onValueChange={(value) => setItemsPerPage(Number(value))}>
                    <SelectTrigger className="w-20 h-9 border-gray-300">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="20">20</SelectItem>
                      <SelectItem value="30">30</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-gray-600">per page</span>
                </div>

                {/* Page navigation */}
                <div className="flex items-center gap-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(currentPage - 1)}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </Button>
                  <div className="flex gap-1">
                    {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                      let pageNumber;
                      if (totalPages <= 5) {
                        pageNumber = i + 1;
                      } else if (currentPage <= 3) {
                        pageNumber = i + 1;
                      } else if (currentPage >= totalPages - 2) {
                        pageNumber = totalPages - 4 + i;
                      } else {
                        pageNumber = currentPage - 2 + i;
                      }
                      
                      return (
                        <Button
                          key={pageNumber}
                          variant={currentPage === pageNumber ? "default" : "outline"}
                          size="sm"
                          onClick={() => setCurrentPage(pageNumber)}
                          className={currentPage === pageNumber ? "bg-teal-600 hover:bg-teal-700" : ""}
                        >
                          {pageNumber}
                        </Button>
                      );
                    })}
                  </div>
                  <Button 
                    variant="outline" 
                    size="sm"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(currentPage + 1)}
                  >
                    Next
                    <ChevronRightIcon className="w-4 h-4" />
                  </Button>
                </div>

                {/* Results info */}
                <div className="text-sm text-gray-600">
                  Showing {startIndex + 1}-{Math.min(endIndex, filteredAndSortedProducts.length)} of {filteredAndSortedProducts.length}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

// Product Card Component
function ProductCard({ product, viewMode, onClick }: { product: Product; viewMode: "grid" | "list"; onClick: () => void }) {
  const { addToCart } = useCart();
  const { getListsContainingProduct } = useLists();
  const listsContainingProduct = getListsContainingProduct(product.id);
  const isInAnyList = listsContainingProduct.length > 0;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      quantity: 1,
      image_url: product.image,
      category: product.category,
    });
  };

  if (viewMode === "list") {
    return (
      <Card className="p-6 hover:shadow-xl transition-all duration-300 border-gray-200 group cursor-pointer relative" onClick={onClick}>
        {/* Add to List Button */}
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
              <button className="p-2 rounded-full bg-white shadow-md hover:bg-teal-50 transition-colors group/heart">
                <Heart className={`w-5 h-5 transition-colors ${isInAnyList ? 'text-teal-600 fill-teal-600' : 'text-gray-400 group-hover/heart:text-teal-600'}`} />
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
                  <h3 className="text-xl text-gray-900 group-hover:text-teal-600 transition-colors">
                    {product.name}
                  </h3>
                  <p className="text-sm text-gray-600 mt-1">{product.description}</p>
                </div>
                {product.prescription_required && (
                  <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50">
                    Rx Required
                  </Badge>
                )}
              </div>
              <div className="flex gap-2 mt-2">
                <Badge variant="secondary" className="bg-gray-100 text-gray-700 capitalize text-xs">
                  {product.subcategory}
                </Badge>
                <Badge variant="secondary" className="bg-gray-100 text-gray-700 text-xs">
                  {product.type}
                </Badge>
              </div>
            </div>
            <div className="flex items-center justify-between mt-4">
              <div className="text-2xl text-teal-600">€{product.price.toFixed(2)}</div>
              <Button 
                className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white"
                onClick={handleAddToCart}
              >
                <ShoppingCart className="w-4 h-4 mr-2" />
                Add to Cart
              </Button>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden hover:shadow-xl transition-all duration-300 border-gray-200 group cursor-pointer relative flex flex-col h-full" onClick={onClick}>
      {/* Add to List Button */}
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
            <button className="p-2 rounded-full bg-white shadow-md hover:bg-teal-50 transition-colors group/heart">
              <Heart className={`w-5 h-5 transition-colors ${isInAnyList ? 'text-teal-600 fill-teal-600' : 'text-gray-400 group-hover/heart:text-teal-600'}`} />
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
        {product.prescription_required && (
          <Badge className="absolute top-3 right-3 bg-amber-500 text-white">
            Rx Required
          </Badge>
        )}
        {product.stock < 10 && product.stock > 0 && (
          <Badge className="absolute bottom-3 right-3 bg-red-500 text-white">
            Low Stock
          </Badge>
        )}
      </div>
      <div className="p-5 space-y-3 flex flex-col flex-1">
        <div className="flex-1">
          <h3 className="text-lg text-gray-900 group-hover:text-teal-600 transition-colors mb-1">
            {product.name}
          </h3>
          <p className="text-sm text-gray-600 line-clamp-2">{product.description}</p>
        </div>
        <div className="flex gap-2">
          <Badge variant="secondary" className="bg-gray-100 text-gray-700 text-xs">
            {product.subcategory}
          </Badge>
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-gray-100 mt-auto">
          <div className="text-2xl text-teal-600">€{product.price.toFixed(2)}</div>
          <Button 
            size="sm" 
            className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white"
            onClick={handleAddToCart}
          >
            <ShoppingCart className="w-4 h-4 mr-1" />
            Add
          </Button>
        </div>
      </div>
    </Card>
  );
}
