import { Briefcase, FileText, Calendar, FolderOpen, MessageSquare, User, LogOut, ChevronDown, LayoutDashboard } from "lucide-react";
import { Button } from "./ui/button";
import { useState } from "react";
import mediloopLogo from "figma:asset/d42e637aed9b95bedc02c3e1d6cca97f04e824fc.png";
import { useAuth } from "./AuthContext";
import { RoleSwitcher } from "./RoleSwitcher";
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

export function RecruitmentHeader() {
  const { isAuthenticated, user, logout } = useAuth();
  const [cartOpen, setCartOpen] = useState(false);

  const navigationItems = [
    { label: "Dashboard", icon: <Briefcase className="w-4 h-4" />, href: "#/recruitment/dashboard" },
    { label: "My Applications", icon: <FileText className="w-4 h-4" />, href: "#/recruitment/applications" },
    { label: "Interviews", icon: <Calendar className="w-4 h-4" />, href: "#/recruitment/interviews" },
    { label: "Documents", icon: <FolderOpen className="w-4 h-4" />, href: "#/recruitment/documents" },
    { label: "Messages", icon: <MessageSquare className="w-4 h-4" />, href: "#/recruitment/messages" },
  ];

  return (
    <header className="w-full bg-white/95 backdrop-blur-md sticky top-0 z-50 border-b border-gray-100">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-6">
        <div className="flex justify-between items-center h-20 gap-4">
          {/* Logo with "Careers" Badge */}
          <div className="flex items-center gap-3 flex-shrink-0">
            <a href="#/" className="flex items-center gap-3">
              <img 
                src={mediloopLogo}
                alt="Mediloop"
                className="h-12 w-auto cursor-pointer"
              />
              <div className="hidden sm:flex flex-col">
                <span className="text-lg font-bold text-gray-900">Mediloop</span>
                <span className="text-xs text-teal-600 font-semibold tracking-wide">CAREERS</span>
              </div>
            </a>
          </div>

          {/* Navigation - Desktop */}
          <nav className="hidden xl:flex items-center space-x-1 flex-1 justify-center">
            {navigationItems.map((item, index) => (
              <a
                key={index}
                href={item.href}
                className="flex items-center gap-2 px-4 py-2.5 text-gray-700 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-all text-sm font-medium"
              >
                {item.icon}
                <span>{item.label}</span>
              </a>
            ))}
          </nav>

          {/* Right Side Actions */}
          <div className="flex items-center gap-3">
            {/* Country, Language, Currency */}
            <div className="hidden lg:flex items-center gap-2">
              <CountryButton />
              <LanguageSelector />
              <CurrencySelector />
            </div>

            {/* Cart */}
            <CartButton 
              isOpen={cartOpen}
              onToggle={() => setCartOpen(!cartOpen)}
            />

            {/* Role Switcher & User Menu */}
            {isAuthenticated && user ? (
              <>
                {/* Role Switcher - Show if user has multiple roles */}
                {user.roles && user.roles.length > 1 && <RoleSwitcher />}
                
                {/* User Avatar Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="flex items-center gap-2 hover:bg-purple-50">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center text-white">
                        {user?.name?.[0]?.toUpperCase() || 'C'}
                      </div>
                      <div className="hidden md:flex flex-col items-start">
                        <span className="text-sm text-gray-900">{user?.name}</span>
                        <span className="text-xs text-gray-500">Candidate</span>
                      </div>
                      <ChevronDown className="w-4 h-4 text-gray-400" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-72">
                    <DropdownMenuLabel className="flex items-center gap-3 pb-2">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center text-white text-lg">
                        {user?.name?.[0]?.toUpperCase() || 'C'}
                      </div>
                      <div>
                        <p className="text-sm text-gray-900">{user?.name}</p>
                        <p className="text-xs text-gray-500">{user?.email}</p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    
                    <DropdownMenuItem onClick={() => window.location.href = '#/recruitment/dashboard'}>
                      <LayoutDashboard className="w-4 h-4 mr-2" />
                      Candidate Dashboard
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
                  Sign Up
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Navigation */}
        <nav className="xl:hidden flex items-center overflow-x-auto pb-3 gap-2 scrollbar-hide">
          {navigationItems.map((item, index) => (
            <a
              key={index}
              href={item.href}
              className="flex items-center gap-2 px-3 py-2 text-gray-700 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-all text-sm font-medium whitespace-nowrap"
            >
              {item.icon}
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}