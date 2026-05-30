import { useAuth } from "./AuthContext";
import type { UserRole } from "./AuthContext";
import { Button } from "./ui/button";
import { useState, useEffect, type ReactNode } from "react";
import mediloopLogo from "figma:asset/d42e637aed9b95bedc02c3e1d6cca97f04e824fc.png";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "./ui/navigation-menu";
import { AuthDialog } from "./AuthDialog";
import CartButton from "./CartButton";
import { LanguageSelector } from "./LanguageSelector";
import { CurrencySelector } from "./CurrencySelector";
import { CountryButton } from "./CountryButton";
import { RoleSwitcher } from "./RoleSwitcher";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuGroup,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuPortal,
  DropdownMenuSubContent,
} from "./ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { toast } from "sonner";
import { 
  Package, 
  Heart, 
  Watch, 
  Pill, 
  Video, 
  FileText, 
  Truck, 
  Clock, 
  Users,
  Stethoscope, 
  Building2, 
  HandshakeIcon, 
  ArrowRight, 
  User, 
  LogOut, 
  ChevronDown, 
  RefreshCw,
  Briefcase,
  Menu,
  X,
  Store,
} from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import {
  buildProviderNavItems,
  type ProviderNavItemId,
} from "../../lib/navigation/providerNav";
import {
  getCareersHomeUrl,
  getDashboardLoginUrl,
  getDashboardSignupUrl,
  getMarketplaceProductsUrl,
} from "../../lib/publicAppUrls";

export function Header() {
  const { isAuthenticated, user, logout, switchRole } = useAuth();
  const { t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMegaTab, setActiveMegaTab] = useState("all");
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const isPharmacist = user?.activeRole === 'pharmacist' || user?.roles?.includes('pharmacist');

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error("Passwords don't match");
      return;
    }
    
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    // TODO: Implement password change with Supabase
    toast.success("Password changed successfully");
    setShowPasswordDialog(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "DELETE") {
      toast.error('Please type "DELETE" to confirm');
      return;
    }

    // TODO: Implement soft delete with Supabase
    toast.success("Account deletion scheduled. Your account will be archived for 6 months.");
    setShowDeleteDialog(false);
    setDeleteConfirmText("");
    
    // Logout after deletion
    setTimeout(() => {
      logout();
    }, 2000);
  };

  // Listen for custom openCart event
  useEffect(() => {
    const handleOpenCart = () => {
      setCartOpen(true);
    };
    
    window.addEventListener('openCart', handleOpenCart);
    return () => {
      window.removeEventListener('openCart', handleOpenCart);
    };
  }, []);

  // Product categories with subcategories
  const productCategories = [
    {
      id: "all",
      label: t('nav.allProducts'),
      icon: <Package className="w-5 h-5" />,
      image: "https://images.unsplash.com/photo-1543709533-c032159da7b0?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMG1lZGljaW5lJTIwYm90dGxlc3xlbnwxfHx8fDE3NjE0NjgwODN8MA&ixlib=rb-4.1.0&q=80&w=1080",
      subcategories: []
    },
    {
      id: "parapharmacy",
      label: t('nav.parapharmacy'),
      icon: <Heart className="w-5 h-5" />,
      image: "https://images.unsplash.com/photo-1629198688000-71f23e745b6e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxza2luY2FyZSUyMGNvc21ldGljcyUyMHBhcmFwaGFybWFjeXxlbnwxfHx8fDE3NjE1Mjk1OTd8MA&ixlib=rb-4.1.0&q=80&w=1080",
      subcategories: [
        {
          title: t('header.skincare'),
          items: [t('header.faceCare'), t('header.bodyCare'), t('header.sunProtection'), t('header.antiAging')]
        },
        {
          title: t('header.vitaminsSupplements'),
          items: [t('header.multivitamins'), t('header.vitaminD'), t('header.omega3'), t('header.probiotics')]
        },
        {
          title: t('header.babyCare'),
          items: [t('header.diapers'), t('header.babyFood'), t('header.babyHygiene'), t('header.babySafety')]
        },
        {
          title: t('header.firstAid'),
          items: [t('header.bandages'), t('header.antiseptics'), t('header.painRelief'), "Wound Care"]
        }
      ]
    },
    {
      id: "wearables",
      label: t('nav.medicalDevices'),
      icon: <Watch className="w-5 h-5" />,
      image: "https://images.unsplash.com/photo-1758348844355-2ef28345979d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxmaXRuZXNzJTIwc21hcnR3YXRjaCUyMHdlYXJhYmxlfGVufDF8fHx8MTc2MTUzMTg3NXww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      subcategories: [
        {
          title: "Smart Watches",
          items: ["Apple Watch", "Fitbit", "Samsung Galaxy Watch", "Garmin"]
        },
        {
          title: "Health Monitors",
          items: [t('header.bloodPressureMonitors'), t('header.glucoseMeters'), "Heart Rate", "Sleep Trackers"]
        },
        {
          title: "Fitness Trackers",
          items: ["Activity Bands", "Step Counters", "Calorie Trackers", "Sports Watches"]
        },
        {
          title: "Medical Devices",
          items: ["Schiller", "Kligo", "Connected Scales", t('header.thermometers')]
        }
      ]
    },
    ...(isPharmacist ? [{
      id: "pharmacy",
      label: t('nav.prescriptionMedications'),
      icon: <Pill className="w-5 h-5" />,
      image: "https://images.unsplash.com/photo-1543709533-c032159da7b0?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMG1lZGljaW5lJTIwYm90dGxlc3xlbnwxfHx8fDE3NjE0NjgwODN8MA&ixlib=rb-4.1.0&q=80&w=1080",
      subcategories: [
        {
          title: t('nav.prescriptionMedications'),
          items: [t('header.antibiotics'), t('header.painManagement'), "Cardiovascular", "Diabetes"]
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
    }] : [])
  ];

  const servicesMenu = [
    { label: t('nav.teleconsultations'), icon: <Video className="w-4 h-4" />, href: "#/teleconsultations" },
    { label: t('nav.prescriptionManagement'), icon: <FileText className="w-4 h-4" />, href: "#/prescriptions" },
    { label: t('nav.medicationDelivery'), icon: <Truck className="w-4 h-4" />, href: "#/delivery" },
    { label: t('nav.chronicCareManagement'), icon: <Clock className="w-4 h-4" />, href: "#/chronic-care" }
  ];

  const solutionsMenu = [
    { label: t('nav.forPatients'), icon: <Users className="w-4 h-4" />, href: "#/for-patients" },
    { label: t('nav.forHealthcareProviders'), icon: <Stethoscope className="w-4 h-4" />, href: "#/for-providers" },
    { label: t('nav.forPharmacists'), icon: <Pill className="w-4 h-4" />, href: "#/for-pharmacists" },
    { label: t('nav.forOrganizations'), icon: <Building2 className="w-4 h-4" />, href: "#/for-organizations" },
    { label: t('nav.partner'), icon: <HandshakeIcon className="w-4 h-4" />, href: "#/become-partner" },
  ];

  const providerNavIcons: Record<ProviderNavItemId, ReactNode> = {
    "become-partner": <HandshakeIcon className="w-4 h-4" />,
    "supplier-portal": <Store className="w-4 h-4" />,
    "pharmacy-solutions": <Pill className="w-4 h-4" />,
    "clinics-hospitals": <Building2 className="w-4 h-4" />,
    "partner-program": <Briefcase className="w-4 h-4" />,
  };

  const forProvidersMenu = buildProviderNavItems().map((item) => ({
    id: item.id,
    label: t(`nav.${item.labelKey}`),
    icon: providerNavIcons[item.id],
    href: item.href,
  }));

  const aboutMenu = [
    { label: t('nav.aboutUs'), href: "#/about-us" },
    { label: t('nav.howItWorks'), href: "#/how-it-works" },
    { label: t('nav.whyMediloop'), href: "#/about" },
    { label: "Why We Care", href: "#/why-we-care" },
    { label: "Rewards Program", href: "#/rewards" },
    { label: t('nav.contact'), href: "#/contact" }
  ];

  const activeCategory = productCategories.find(cat => cat.id === activeMegaTab) || productCategories[1];

  return (
    <header className="w-full bg-white/95 backdrop-blur-md sticky top-0 z-50 border-b border-gray-100">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <a href="#/" className="flex items-center gap-3">
              <img 
                src={mediloopLogo}
                alt="Mediloop"
                className="h-16 w-auto cursor-pointer"
              />
              <span className="text-xl font-bold text-gray-900">Mediloop</span>
            </a>
          </div>

          {/* Navigation */}
          <NavigationMenu className="hidden lg:flex" viewport={false}>
            <NavigationMenuList className="space-x-2">
              {/* Products with Mega Menu */}
              <NavigationMenuItem>
                <NavigationMenuTrigger 
                  className="text-gray-700 hover:text-teal-600 data-[state=open]:text-teal-600 bg-transparent hover:bg-teal-50 data-[state=open]:bg-teal-50 text-base"
                  onMouseEnter={() => setActiveMegaTab("all")}
                >
                  {t('nav.products')}
                </NavigationMenuTrigger>
                <NavigationMenuContent className="mega-menu-full-width">
                    <div className="flex gap-8 py-8 px-6 lg:px-8">
                        {/* Left Sidebar - Category Tabs */}
                        <div className="w-56 flex-shrink-0 bg-gradient-to-br from-gray-50 to-teal-50 rounded-xl p-3">
                          <div className="space-y-1">
                            {productCategories.map((category) => (
                              <button
                                key={category.id}
                                onMouseEnter={() => setActiveMegaTab(category.id)}
                                onClick={() => window.location.href = `/products?category=${category.id}`}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all text-left ${
                                  activeMegaTab === category.id
                                    ? "bg-violet-100 text-violet-700"
                                    : "text-gray-700 hover:bg-violet-50 hover:text-violet-600"
                                }`}
                              >
                                {category.icon}
                                <span className={activeMegaTab === category.id ? "font-semibold" : "font-medium"}>{category.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Right Content - Subcategories */}
                        <div className="flex-1 min-h-[400px]">
                          {activeMegaTab === "all" ? (
                            <div className="flex items-center justify-center h-full">
                              <div className="text-center space-y-4">
                                <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-teal-500 to-blue-500 flex items-center justify-center">
                                  <Package className="w-8 h-8 text-white" />
                                </div>
                                <h3 className="text-2xl text-gray-900">Browse All Products</h3>
                                <p className="text-gray-600">Explore our complete catalog</p>
                                <Button 
                                  onClick={() => { window.location.href = getMarketplaceProductsUrl(); }}
                                  className="bg-teal-600 hover:bg-teal-700 text-white mt-4"
                                >
                                  View All Products
                                  <ArrowRight className="w-4 h-4 ml-2" />
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex gap-8 h-full">
                              {/* Featured Image */}
                              <div className="w-64 flex-shrink-0">
                                <div className="relative h-full rounded-xl overflow-hidden shadow-lg">
                                  <ImageWithFallback 
                                    src={activeCategory.image}
                                    alt={activeCategory.label}
                                    className="w-full h-full object-cover"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                                  <div className="absolute bottom-4 left-4 text-white">
                                    <div className="text-sm opacity-90">Explore</div>
                                    <div className="font-medium text-lg">{activeCategory.label}</div>
                                  </div>
                                </div>
                              </div>

                              {/* Subcategories Grid */}
                              <div className="flex-1">
                                <div className="grid grid-cols-3 gap-8">
                                  {activeCategory.subcategories.map((subcat, index) => (
                                    <div key={index} className="space-y-3">
                                      <h4 className="font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-200">{subcat.title}</h4>
                                      <ul className="space-y-2">
                                        {subcat.items.map((item, itemIndex) => (
                                          <li key={itemIndex}>
                                            <a 
                                              href={`/products?category=${activeCategory.id}&subcategory=${subcat.title}&item=${item}`}
                                              className="subcategory-link text-sm text-gray-600 hover:text-violet-700 hover:font-semibold transition-all flex items-center px-2 py-1.5 rounded-md hover:bg-violet-50 relative hover:pl-8"
                                            >
                                              <ArrowRight 
                                                className="subcategory-arrow absolute left-2 w-3 h-3" 
                                              />
                                              {item}
                                            </a>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                    </div>
                </NavigationMenuContent>
              </NavigationMenuItem>

              {/* Services Dropdown */}
              <NavigationMenuItem>
                <NavigationMenuTrigger className="text-gray-700 hover:text-teal-600 data-[state=open]:text-teal-600 bg-transparent hover:bg-teal-50 data-[state=open]:bg-teal-50 text-base">
                  {t('nav.services')}
                </NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="w-72 p-0 m-0">
                    {servicesMenu.map((item, index) => (
                      <li key={index}>
                        <NavigationMenuLink asChild>
                          <a
                            href={item.href}
                            className="flex items-center gap-3 px-4 py-3.5 hover:bg-violet-50 transition-colors text-gray-700 hover:text-violet-700 no-underline"
                          >
                            <div className="text-gray-600 flex items-center justify-center flex-shrink-0">
                              {item.icon}
                            </div>
                            <span className="font-medium">{item.label}</span>
                          </a>
                        </NavigationMenuLink>
                      </li>
                    ))}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>

              {/* Solutions Dropdown */}
              <NavigationMenuItem>
                <NavigationMenuTrigger className="text-gray-700 hover:text-teal-600 data-[state=open]:text-teal-600 bg-transparent hover:bg-blue-50 data-[state=open]:bg-blue-50 text-base">
                  {t('nav.solutions')}
                </NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="w-80 p-0 m-0">
                    {solutionsMenu.map((item, index) => (
                      <li key={index}>
                        <NavigationMenuLink asChild>
                          <a
                            href={item.href}
                            className="flex items-center gap-3 px-4 py-3.5 hover:bg-violet-50 transition-colors text-gray-700 hover:text-violet-700 no-underline"
                          >
                            <div className="text-gray-600 flex items-center justify-center flex-shrink-0">
                              {item.icon}
                            </div>
                            <span className="font-medium">{item.label}</span>
                          </a>
                        </NavigationMenuLink>
                      </li>
                    ))}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>

              {/* For Providers gateway */}
              <NavigationMenuItem>
                <NavigationMenuTrigger className="text-gray-700 hover:text-teal-600 data-[state=open]:text-teal-600 bg-transparent hover:bg-violet-50 data-[state=open]:bg-violet-50 text-base">
                  {t('nav.forProviders')}
                </NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="w-80 p-0 m-0">
                    {forProvidersMenu.map((item) => (
                      <li key={item.id}>
                        <NavigationMenuLink asChild>
                          <a
                            href={item.href}
                            className="flex items-center gap-3 px-4 py-3.5 hover:bg-violet-50 transition-colors text-gray-700 hover:text-violet-700 no-underline"
                          >
                            <div className="text-gray-600 flex items-center justify-center flex-shrink-0">
                              {item.icon}
                            </div>
                            <span className="font-medium">{item.label}</span>
                          </a>
                        </NavigationMenuLink>
                      </li>
                    ))}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>

              {/* About Dropdown */}
              <NavigationMenuItem>
                <NavigationMenuTrigger className="text-gray-700 hover:text-teal-600 data-[state=open]:text-teal-600 bg-transparent hover:bg-teal-50 data-[state=open]:bg-teal-50 text-base">
                  {t('nav.about')}
                </NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="w-56 p-0 m-0">
                    {aboutMenu.map((item, index) => (
                      <li key={index}>
                        <NavigationMenuLink asChild>
                          <a
                            href={item.href}
                            className="block px-4 py-3 hover:bg-gray-50 transition-colors text-gray-700 hover:text-teal-600 font-medium no-underline"
                          >
                            {item.label}
                          </a>
                        </NavigationMenuLink>
                      </li>
                    ))}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>

          {/* Right side */}
          <div className="flex items-center space-x-2">
            {/* Language Selector */}
            <div className="hidden md:block">
              <LanguageSelector />
            </div>
            
            {/* Currency Selector */}
            <div className="hidden md:block">
              <CurrencySelector />
            </div>
            
            {/* Country Button */}
            <div className="hidden md:block">
              <CountryButton />
            </div>
            
            {/* Cart Button */}
            <CartButton isOpen={cartOpen} onOpenChange={setCartOpen} />

            <button
              type="button"
              className="lg:hidden p-2 text-gray-700"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>

            <div className="hidden md:flex items-center space-x-2">
              {isAuthenticated ? (
                <>
                  {/* Avatar Dropdown Menu */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" className="flex items-center gap-2 rounded-xl hover:bg-teal-50">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-teal-500 to-blue-600 flex items-center justify-center text-white">
                          {user?.name?.[0]?.toUpperCase() || 'U'}
                        </div>
                        <div className="hidden lg:flex flex-col items-start">
                          <span className="text-sm text-gray-900">{user?.name}</span>
                          <span className="text-xs text-gray-500">{user?.roles?.[0] || 'Patient'}</span>
                        </div>
                        <ChevronDown className="w-4 h-4 text-gray-400" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-72">
                      <DropdownMenuLabel className="flex items-center gap-3 pb-2">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-teal-500 to-blue-600 flex items-center justify-center text-white text-lg">
                          {user?.name?.[0]?.toUpperCase() || 'U'}
                        </div>
                        <div>
                          <p className="text-sm text-gray-900">{user?.name}</p>
                          <p className="text-xs text-gray-500">{user?.email}</p>
                          <p className="text-xs text-teal-600 font-medium mt-0.5">Active: {user?.activeRole || user?.roles?.[0]}</p>
                        </div>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      
                      {/* Show both dashboards if user is a candidate */}
                      {user?.roles?.includes('candidate') ? (
                        <>
                          <DropdownMenuItem onClick={() => window.location.href = '#/patient-dashboard'}>
                            <User className="w-4 h-4 mr-2" />
                            Patient Dashboard
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => window.location.href = '#/recruitment/dashboard'}>
                            <Briefcase className="w-4 h-4 mr-2" />
                            Candidate Portal
                          </DropdownMenuItem>
                        </>
                      ) : (
                        <DropdownMenuItem onClick={() => {
                          if (user?.activeRole === 'candidate') {
                            window.location.href = '#/recruitment/dashboard';
                          } else {
                            window.location.href = '#/patient-dashboard';
                          }
                        }}>
                          <User className="w-4 h-4 mr-2" />
                          Dashboard
                        </DropdownMenuItem>
                      )}
                      
                      {/* Role Switcher - only show if user has multiple roles */}
                      {user && user.roles && user.roles.length > 1 && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuGroup>
                            <div className="px-2 py-1.5 text-xs text-gray-500 font-medium">Switch Role</div>
                            {user.roles.map((role) => (
                              <DropdownMenuItem 
                                key={role}
                                onClick={() => switchRole(role as UserRole)}
                                className={user.activeRole === role ? "bg-teal-50 text-teal-700" : ""}
                              >
                                <RefreshCw className="w-4 h-4 mr-2" />
                                {role.charAt(0).toUpperCase() + role.slice(1)}
                                {user.activeRole === role && <span className="ml-auto text-xs">✓</span>}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuGroup>
                        </>
                      )}
                      
                      <DropdownMenuSeparator />
                      
                      <DropdownMenuItem onClick={logout}>
                        <LogOut className="w-4 h-4 mr-2" />
                        Log Out
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              ) : (
                <>
                  <Button 
                    variant="ghost" 
                    className="text-gray-700 hover:text-teal-600 hover:bg-teal-50 text-base"
                    onClick={() => window.location.href = getDashboardLoginUrl()}
                  >
                    {t('common.login')}
                  </Button>
                  <Button 
                    className="bg-teal-600 hover:bg-teal-700 text-white px-6 py-2.5 rounded-xl"
                    onClick={() => window.location.href = getDashboardSignupUrl()}
                  >
                    {t('common.getStarted')}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden py-4 border-t border-gray-100">
            <div className="flex flex-col space-y-4">
              <a href={getMarketplaceProductsUrl()} className="text-gray-700 font-medium">{t('nav.products')}</a>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 pt-2">
                {t('nav.solutions')}
              </p>
              {solutionsMenu.map((item, index) => (
                <a key={index} href={item.href} className="text-gray-700 font-medium pl-2">
                  {item.label}
                </a>
              ))}
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 pt-2">
                {t('nav.forProviders')}
              </p>
              {forProvidersMenu.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  className="text-gray-700 font-medium pl-2"
                >
                  {item.label}
                </a>
              ))}
              <a href="#/blog" className="text-gray-700 font-medium">Blog</a>
              <a href={getCareersHomeUrl()} className="text-gray-700 font-medium">{t('nav.careers')}</a>
              <a href="#/about" className="text-gray-700 font-medium">{t('nav.about')}</a>
              <a href="#/rewards" className="text-gray-700 font-medium">Rewards</a>
              <a href="#/contact" className="text-gray-700 font-medium">{t('nav.contact')}</a>
              <div className="pt-4 border-t border-gray-100 flex flex-col space-y-3">
                {isAuthenticated ? (
                  <>
                    <RoleSwitcher />
                  </>
                ) : (
                  <>
                    <Button 
                      variant="ghost" 
                      className="justify-start text-gray-700"
                      onClick={() => window.location.href = getDashboardLoginUrl()}
                    >
                      Log in
                    </Button>
                    <Button 
                      className="bg-teal-600 hover:bg-teal-700 text-white"
                      onClick={() => window.location.href = getDashboardSignupUrl()}
                    >
                      Get Started
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      
      {/* Auth Dialog */}
      <AuthDialog 
        open={authDialogOpen} 
        onOpenChange={setAuthDialogOpen}
        defaultTab="signup"
      />

      {/* Password Change Dialog */}
      <Dialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Change Password</DialogTitle>
            <DialogDescription>
              Enter your current password and a new password to update your account.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="current-password">Current Password</Label>
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm Password</Label>
              <Input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              className="bg-gray-100 hover:bg-gray-200 text-gray-700"
              onClick={() => setShowPasswordDialog(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-teal-600 hover:bg-teal-700 text-white"
              onClick={handleChangePassword}
            >
              Change Password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Account Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Delete Account</DialogTitle>
            <DialogDescription>
              This action cannot be undone. This will permanently delete your account and remove your data from our servers.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="delete-confirm">Type "DELETE" to confirm</Label>
              <Input
                id="delete-confirm"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              className="bg-gray-100 hover:bg-gray-200 text-gray-700"
              onClick={() => setShowDeleteDialog(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleDeleteAccount}
            >
              Delete Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}