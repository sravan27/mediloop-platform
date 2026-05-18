import { Menu, X, Package, Pill, Watch, Heart, Video, FileText, Truck, Clock, Users, Building2, Stethoscope, HandshakeIcon, ArrowRight, LogOut, User } from "lucide-react";
import { Button } from "./ui/button";
import { useState } from "react";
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
import { useAuth } from "./AuthContext";
import { AuthDialog } from "./AuthDialog";
import CartButton from "./CartButton";
import { LanguageSelector } from "./LanguageSelector";
import { CurrencySelector } from "./CurrencySelector";
import { CountryButton } from "./CountryButton";

// Mock auth state - replace with real auth later
const isPharmacist = false;

export function HeaderWithLists() {
  const { isAuthenticated, user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMegaTab, setActiveMegaTab] = useState("all");
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  // Product categories with subcategories
  const productCategories = [
    {
      id: "all",
      label: "All Products",
      icon: <Package className="w-5 h-5" />,
      image: "https://images.unsplash.com/photo-1543709533-c032159da7b0?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMG1lZGljaW5lJTIwYm90dGxlc3xlbnwxfHx8fDE3NjE0NjgwODN8MA&ixlib=rb-4.1.0&q=80&w=1080",
      subcategories: []
    },
    {
      id: "parapharmacy",
      label: "Parapharmacy",
      icon: <Heart className="w-5 h-5" />,
      image: "https://images.unsplash.com/photo-1629198688000-71f23e745b6e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxza2luY2FyZSUyMGNvc21ldGljcyUyMHBhcmFwaGFybWFjeXxlbnwxfHx8fDE3NjE1Mjk1OTd8MA&ixlib=rb-4.1.0&q=80&w=1080",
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
      id: "wearables",
      label: "Wearables",
      icon: <Watch className="w-5 h-5" />,
      image: "https://images.unsplash.com/photo-1758348844355-2ef28345979d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxmaXRuZXNzJTIwc21hcnR3YXRjaCUyMHdlYXJhYmxlfGVufDF8fHx8MTc2MTUzMTg3NXww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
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
    },
    ...(isPharmacist ? [{
      id: "pharmacy",
      label: "Pharmacy",
      icon: <Pill className="w-5 h-5" />,
      image: "https://images.unsplash.com/photo-1543709533-c032159da7b0?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMG1lZGljaW5lJTIwYm90dGxlc3xlbnwxfHx8fDE3NjE0NjgwODN8MA&ixlib=rb-4.1.0&q=80&w=1080",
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
    }] : [])
  ];

  const servicesMenu = [
    { label: "Teleconsultations", icon: <Video className="w-4 h-4" />, href: "#/teleconsultations" },
    { label: "Prescription Management", icon: <FileText className="w-4 h-4" />, href: "#/prescriptions" },
    { label: "Medication Delivery", icon: <Truck className="w-4 h-4" />, href: "#/delivery" },
    { label: "Chronic Care Management", icon: <Clock className="w-4 h-4" />, href: "#/chronic-care" }
  ];

  const solutionsMenu = [
    { label: "For Patients", icon: <Users className="w-4 h-4" />, href: "#/patients" },
    { label: "For Healthcare Providers", icon: <Stethoscope className="w-4 h-4" />, href: "#/providers" },
    { label: "For Pharmacists", icon: <Pill className="w-4 h-4" />, href: "#/pharmacists" },
    { label: "For Health Organizations", icon: <Building2 className="w-4 h-4" />, href: "#/organizations" },
    { label: "Become a Partner", icon: <HandshakeIcon className="w-4 h-4" />, href: "#/become-partner" }
  ];

  const aboutMenu = [
    { label: "About Us", href: "#/about-us" },
    { label: "How It Works", href: "#/how-it-works" },
    { label: "Why Mediloop", href: "#/why-mediloop" },
    { label: "Why We Care", href: "#/why-we-care" },
    { label: "Rewards Program", href: "#/rewards" },
    { label: "Contact", href: "#/contact" }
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
                  Products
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
                                onClick={() => window.location.href = `#/products?category=${category.id}`}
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
                                  onClick={() => window.location.href = "#/products"}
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
                                              href={`#/products?category=${activeCategory.id}&subcategory=${subcat.title}&item=${item}`}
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
                  Services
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
                  Solutions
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

              {/* About Dropdown */}
              <NavigationMenuItem>
                <NavigationMenuTrigger className="text-gray-700 hover:text-teal-600 data-[state=open]:text-teal-600 bg-transparent hover:bg-teal-50 data-[state=open]:bg-teal-50 text-base">
                  About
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

            <div className="hidden md:flex items-center space-x-2">
              {isAuthenticated ? (
                <>
                  <Button 
                    variant="ghost" 
                    className="text-gray-700 hover:text-teal-600 hover:bg-teal-50 text-base"
                    onClick={() => window.location.href = '#/personal-details'}
                  >
                    <User className="w-4 h-4 mr-2" />
                    {user?.name || 'Profile'}
                  </Button>
                  <Button 
                    variant="ghost" 
                    className="text-gray-700 hover:text-red-600 hover:bg-red-50 text-base"
                    onClick={logout}
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Log out
                  </Button>
                </>
              ) : (
                <>
                  <Button 
                    variant="ghost" 
                    className="text-gray-700 hover:text-teal-600 hover:bg-teal-50 text-base"
                    onClick={() => setAuthDialogOpen(true)}
                  >
                    Log in
                  </Button>
                  <Button 
                    className="bg-teal-600 hover:bg-teal-700 text-white px-6 py-2.5 rounded-xl"
                    onClick={() => setAuthDialogOpen(true)}
                  >
                    Get Started
                  </Button>
                </>
              )}
            </div>
            
            {/* Mobile menu button */}
            <button 
              className="lg:hidden p-2 text-gray-700"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden py-4 border-t border-gray-100">
            <div className="flex flex-col space-y-4">
              <a href="#/products" className="text-gray-700">Products</a>
              <a href="#/blog" className="text-gray-700">Blog</a>
              <a href="#/careers" className="text-gray-700">Careers</a>
              <a href="#/about-us" className="text-gray-700">About Us</a>
              <a href="#/why-mediloop" className="text-gray-700">Why Mediloop</a>
              <a href="#/rewards" className="text-gray-700">Rewards</a>
              <a href="#/contact" className="text-gray-700">Contact</a>
              <div className="pt-4 border-t border-gray-100 flex flex-col space-y-3">
                {isAuthenticated ? (
                  <>
                    <Button 
                      variant="ghost" 
                      className="justify-start text-gray-700"
                      onClick={() => window.location.href = '#/personal-details'}
                    >
                      <User className="w-4 h-4 mr-2" />
                      {user?.name || 'Profile'}
                    </Button>
                    <Button 
                      variant="ghost" 
                      className="justify-start text-red-600"
                      onClick={logout}
                    >
                      <LogOut className="w-4 h-4 mr-2" />
                      Log out
                    </Button>
                  </>
                ) : (
                  <>
                    <Button 
                      variant="ghost" 
                      className="justify-start text-gray-700"
                      onClick={() => setAuthDialogOpen(true)}
                    >
                      Log in
                    </Button>
                    <Button 
                      className="bg-teal-600 hover:bg-teal-700 text-white"
                      onClick={() => setAuthDialogOpen(true)}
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
    </header>
  );
}