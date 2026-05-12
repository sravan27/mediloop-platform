import React, { useState } from "react";
import { 
  Home, ShoppingBag, Settings, 
  FileText, User, MapPin, 
  Pill, Video, Heart, Users, CreditCard,
  Share, ChevronDown
} from "lucide-react";
import { Button } from "../ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { cn } from "../ui/utils";

interface SidebarItemProps {
  icon: React.ReactNode;
  label: string;
  isActive?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
  isCollapsible?: boolean;
}

const SidebarItem = ({ icon, label, isActive, onClick, children, isCollapsible }: SidebarItemProps) => {
  const [isOpen, setIsOpen] = useState(false);

  if (isCollapsible && children) {
    return (
      <div>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            "w-full flex items-center justify-between px-4 py-3 rounded-lg text-sm transition-all",
            isActive
              ? "bg-gradient-to-r from-teal-50 to-blue-50 text-teal-700"
              : "text-gray-600 hover:bg-gray-50"
          )}
        >
          <div className="flex items-center gap-3">
            {icon}
            <span>{label}</span>
          </div>
          <ChevronDown className={cn("w-4 h-4 transition-transform", isOpen && "rotate-180")} />
        </button>
        {isOpen && (
          <div className="ml-4 mt-1 space-y-1">
            {children}
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-all",
        isActive
          ? "bg-gradient-to-r from-teal-50 to-blue-50 text-teal-700"
          : "text-gray-600 hover:bg-gray-50"
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
};

const SidebarSubItem = ({ icon, label, isActive, onClick }: SidebarItemProps) => {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm transition-all",
        isActive
          ? "bg-teal-50 text-teal-700"
          : "text-gray-500 hover:bg-gray-50"
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
};

export function PatientDashboardSidebar() {
  const handleNavigate = (path: string) => {
    window.location.hash = path;
  };

  return (
    <aside className="w-64 border-r bg-white h-screen flex flex-col sticky top-0">
      {/* Logo */}
      <div className="p-6 border-b">
        <a href="#" className="flex items-center gap-2">
          <img
            src="/lovable-uploads/187ef6ec-1e9e-4364-af00-215ade5361d3.png"
            alt="Mediloop"
            className="h-8 w-auto"
          />
        </a>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto py-6 px-4 space-y-8">
        <div>
          <p className="px-4 text-xs uppercase tracking-wider text-gray-400 mb-3">Platform</p>
          <div className="space-y-1">
            <SidebarItem
              icon={<Home className="w-5 h-5" />}
              label="Dashboard"
              isActive={true}
              onClick={() => handleNavigate("patient-dashboard")}
            />
            <SidebarItem
              icon={<ShoppingBag className="w-5 h-5" />}
              label="Orders"
              isCollapsible
            >
              <SidebarSubItem
                icon={<ShoppingBag className="w-4 h-4" />}
                label="My Orders"
                onClick={() => handleNavigate("patient-dashboard")}
              />
              <SidebarSubItem
                icon={<CreditCard className="w-4 h-4" />}
                label="Payments"
                onClick={() => handleNavigate("patient-dashboard")}
              />
            </SidebarItem>
            <SidebarItem
              icon={<Pill className="w-5 h-5" />}
              label="Prescriptions"
              onClick={() => handleNavigate("patient-dashboard")}
            />
            <SidebarItem
              icon={<Video className="w-5 h-5" />}
              label="Teleconsultations"
              onClick={() => handleNavigate("patient-dashboard")}
            />
            <SidebarItem
              icon={<Share className="w-5 h-5" />}
              label="Referral"
              onClick={() => handleNavigate("patient-dashboard")}
            />
            <SidebarItem
              icon={<User className="w-5 h-5" />}
              label="Profile"
              isCollapsible
            >
              <SidebarSubItem
                icon={<User className="w-4 h-4" />}
                label="Personal Info"
                onClick={() => handleNavigate("patient-dashboard")}
              />
              <SidebarSubItem
                icon={<MapPin className="w-4 h-4" />}
                label="Addresses"
                onClick={() => handleNavigate("patient-dashboard")}
              />
              <SidebarSubItem
                icon={<Heart className="w-4 h-4" />}
                label="Default Pharmacy"
                onClick={() => handleNavigate("patient-dashboard")}
              />
              <SidebarSubItem
                icon={<Users className="w-4 h-4" />}
                label="My Doctor"
                onClick={() => handleNavigate("patient-dashboard")}
              />
              <SidebarSubItem
                icon={<Users className="w-4 h-4" />}
                label="Next of Kin"
                onClick={() => handleNavigate("patient-dashboard")}
              />
            </SidebarItem>
          </div>
        </div>

        <div>
          <p className="px-4 text-xs uppercase tracking-wider text-gray-400 mb-3">Admin</p>
          <div className="space-y-1">
            <SidebarItem
              icon={<Settings className="w-5 h-5" />}
              label="Settings"
              onClick={() => handleNavigate("patient-dashboard")}
            />
          </div>
        </div>
      </div>

      {/* User Menu */}
      <div className="p-4 border-t">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="w-full justify-start gap-3 h-auto py-3 px-3">
              <Avatar className="h-10 w-10">
                <AvatarImage src="" />
                <AvatarFallback className="bg-gradient-to-br from-teal-500 to-blue-500 text-white">
                  ST
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 text-left">
                <p className="text-sm">sam testington</p>
                <p className="text-xs text-gray-500">Patient</p>
              </div>
              <ChevronDown className="w-4 h-4 text-gray-400" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem>
              <User className="mr-2 h-4 w-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem>
              <CreditCard className="mr-2 h-4 w-4" />
              Billing
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-red-600">
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}
