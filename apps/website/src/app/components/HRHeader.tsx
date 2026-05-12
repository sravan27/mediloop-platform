import { 
  LayoutDashboard, 
  Users, 
  Briefcase, 
  Building2, 
  Calendar, 
  MessageSquare, 
  Settings, 
  LogOut, 
  ChevronDown,
  User,
  Clock,
  UserCheck
} from "lucide-react";
import { Button } from "./ui/button";
import { useState } from "react";
import mediloopLogo from "figma:asset/d42e637aed9b95bedc02c3e1d6cca97f04e824fc.png";
import { useAuth } from "./AuthContext";
import CartButton from "./CartButton";
import { LanguageSelector } from "./LanguageSelector";
import { CurrencySelector } from "./CurrencySelector";
import { CountryButton } from "./CountryButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export function HRHeader() {
  const { isAuthenticated, user, logout } = useAuth();
  const [cartOpen, setCartOpen] = useState(false);

  const navigationItems = [
    { label: "Dashboard", icon: <LayoutDashboard className="w-4 h-4" />, href: "#/hr/dashboard" },
    { label: "Candidates", icon: <Users className="w-4 h-4" />, href: "#/hr/candidates" },
    { label: "Jobs", icon: <Briefcase className="w-4 h-4" />, href: "#/hr/jobs" },
    { label: "Organization", icon: <Building2 className="w-4 h-4" />, href: "#/hr/organization" },
    { label: "Interviews", icon: <Calendar className="w-4 h-4" />, href: "#/hr/interviews" },
    { label: "Availability", icon: <Clock className="w-4 h-4" />, href: "#/hr/availability" },
    { label: "Employees", icon: <UserCheck className="w-4 h-4" />, href: "#/hr/employees" },
  ];

  return (
    <header className="w-full bg-white/95 backdrop-blur-md sticky top-0 z-50 border-b border-gray-100">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-6">
        <div className="flex justify-between items-center h-20 gap-4">
          {/* Logo with "HR Portal" Badge */}
          <div className="flex items-center gap-3 flex-shrink-0">
            <a href="#/" className="flex items-center gap-3">
              <img 
                src={mediloopLogo}
                alt="Mediloop"
                className="h-12 w-auto cursor-pointer"
              />
              <div className="hidden sm:flex flex-col">
                <span className="text-lg font-bold text-gray-900">Mediloop</span>
                <span className="text-xs text-teal-600 font-semibold tracking-wide">HR PORTAL</span>
              </div>
            </a>
          </div>

          {/* Navigation - Desktop */}
          <nav className="hidden xl:flex items-center space-x-1 flex-1 justify-center">
            {navigationItems.map((item, index) => (
              <a
                key={index}
                href={item.href}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-700 hover:text-teal-600 hover:bg-teal-50 transition-colors whitespace-nowrap"
              >
                {item.icon}
                <span className="font-medium">{item.label}</span>
              </a>
            ))}
          </nav>

          {/* Right side */}
          <div className="flex items-center space-x-1 flex-shrink-0">
            {/* Language Selector */}
            <div className="hidden lg:block">
              <LanguageSelector />
            </div>
            
            {/* Currency Selector */}
            <div className="hidden lg:block">
              <CurrencySelector />
            </div>
            
            {/* Country Button */}
            <div className="hidden lg:block">
              <CountryButton />
            </div>
            
            {/* Cart Button */}
            <CartButton isOpen={cartOpen} onOpenChange={setCartOpen} />

            <div className="hidden md:flex items-center space-x-2">
              {isAuthenticated ? (
                <>
                  {/* Avatar Dropdown Menu */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" className="flex items-center gap-2 rounded-xl hover:bg-teal-50">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center text-white">
                          {user?.name?.[0]?.toUpperCase() || 'H'}
                        </div>
                        <div className="hidden lg:flex flex-col items-start">
                          <span className="text-sm text-gray-900">{user?.name}</span>
                          <span className="text-xs text-gray-500">HR Admin</span>
                        </div>
                        <ChevronDown className="w-4 h-4 text-gray-400" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-72">
                      <DropdownMenuLabel className="flex items-center gap-3 pb-2">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center text-white text-lg">
                          {user?.name?.[0]?.toUpperCase() || 'H'}
                        </div>
                        <div>
                          <p className="text-sm text-gray-900">{user?.name}</p>
                          <p className="text-xs text-gray-500">{user?.email}</p>
                        </div>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      
                      <DropdownMenuItem onClick={() => window.location.href = '#/hr/dashboard'}>
                        <LayoutDashboard className="w-4 h-4 mr-2" />
                        HR Dashboard
                      </DropdownMenuItem>
                      
                      <DropdownMenuItem onClick={() => window.location.href = '#/patient-dashboard'}>
                        <User className="w-4 h-4 mr-2" />
                        Patient Dashboard
                      </DropdownMenuItem>
                      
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
                    onClick={() => window.location.href = '#/login'}
                  >
                    Log in
                  </Button>
                  <Button 
                    className="bg-teal-600 hover:bg-teal-700 text-white px-6 py-2.5 rounded-xl"
                    onClick={() => window.location.href = '#/signup'}
                  >
                    Get Started
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}