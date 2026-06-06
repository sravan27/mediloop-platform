
import React, { useEffect } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import { useLocation, useNavigate } from "react-router-dom";
import { 
  Home, ShoppingBag, Settings, 
  FileText, UserCircle, MapPin, 
  Pill, Video, Heart, Users, CreditCard, MessageSquare,
  Share, ImageIcon, Mails, Upload, LayoutDashboard, Wallet
} from "lucide-react";
import SidebarBrand from "./SidebarBrand";
import SidebarSection from "./SidebarSection";
import SidebarItem from "./SidebarItem";
import SidebarCollapsibleItem from "./SidebarCollapsibleItem";
import SidebarSubItem from "./SidebarSubItem";
import SidebarUserMenu from "./SidebarUserMenu";
import { useSidebarUserProfile } from "./hooks/useSidebarUserProfile";
import { useSidebarLogout } from "./hooks/useSidebarLogout";
import { useSidebarNavigation } from "./hooks/useSidebarNavigation";
import { chatAppSidebarShellClass } from "@/lib/chatAppChrome";
import { SidebarNavScrollArea } from "./SidebarNavScrollArea";
import { cn } from "@/lib/utils";

const PatientSidebar = () => {
  const { profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const view = searchParams.get("view") || "home";
  
  const {
    fileInputRef,
    handleAvatarClick,
    handleFileChange
  } = useSidebarUserProfile(profile);
  
  const { handleLogout } = useSidebarLogout();
  
  const {
    isOrdersOpen,
    setIsOrdersOpen,
    isPrescriptionsOpen,
    setIsPrescriptionsOpen,
    isProfileOpen,
    setIsProfileOpen,
    isDashboardsOpen,
    setIsDashboardsOpen,
    navigateToLink
  } = useSidebarNavigation("patient");
  
  // Stay on dashboard page but update view parameters for patient views
  const navigateToPatientView = (viewName: string, tab?: string, tabParam?: string) => {
    console.log(`Navigating to patient view: ${viewName}${tab ? ` with ${tabParam}: ${tab}` : ''}`);
    
    if (tab && tabParam) {
      const path = `/dashboard?view=${viewName}&${tabParam}=${tab}`;
      navigateToLink(path);
    } else {
      const path = `/dashboard?view=${viewName}`;
      navigateToLink(path);
    }
  };

  // Check if we are in orders view and if we have an orders tab parameter
  const ordersTab = searchParams.get("ordersTab");
  
  // Check if we are in profile view and if we have a profile tab parameter
  const profileTab = searchParams.get("profileTab");
  
  // Only make the parent Orders active if we're in the orders view without any specific tab
  // and the dropdown is not open
  const isOrdersActive = view === "orders" && !ordersTab && !isOrdersOpen;
  
  // Only make the parent Profile active if we're in the profile view without any specific tab
  // and the dropdown is not open
  const isProfileActive = view === "profile" && !profileTab && !isProfileOpen;

  const isOperationsDashboardActive =
    (view === "home" || !view) && !isDashboardsOpen;
  const isPaymentsDashboardActive = view === "payments" && !isDashboardsOpen;
  const isDashboardsActive =
    isOperationsDashboardActive || isPaymentsDashboardActive;

  useEffect(() => {
    if (view === "payments" || view === "home") {
      setIsDashboardsOpen(true);
    }
  }, [view, setIsDashboardsOpen]);

  const isElectronicPrescriptionsActive = view === "prescriptions";
  const isUploadedPrescriptionsActive = view === "uploaded-prescriptions";
  const isPrescriptionsActive =
    (isElectronicPrescriptionsActive || isUploadedPrescriptionsActive) &&
    !isPrescriptionsOpen;

  // Use consistent icon sizes for the sidebar
  const iconSize = "w-5 h-5";
  const subIconSize = "w-4 h-4";

  // Add navigation handlers
  const navigateToProfile = () => {
    navigateToPatientView("profile", "personal", "profileTab");
  };
  
  const navigateToBilling = () => {
    navigate("/billing-details");
  };
  
  const navigateToUpgrade = () => {
    navigateToLink("/upgrade");
  };

  return (
    <aside
      className={cn(
        "w-64 min-h-screen flex flex-col sticky top-0 h-screen overflow-hidden",
        chatAppSidebarShellClass,
      )}
    >
      <SidebarBrand />
      
      <SidebarNavScrollArea>
        <SidebarSection title="Platform">
          <SidebarCollapsibleItem
            icon={<LayoutDashboard className={`${iconSize}`} />}
            label="Dashboards"
            isOpen={isDashboardsOpen}
            isActive={isDashboardsActive}
            onOpenChange={(isOpen) => setIsDashboardsOpen(isOpen)}
          >
            <SidebarSubItem
              icon={<Home className={`${subIconSize}`} />}
              label="Operations"
              isActive={isOperationsDashboardActive}
              onClick={() => navigateToPatientView("home")}
            />
            <SidebarSubItem
              icon={<Wallet className={`${subIconSize}`} />}
              label="Payments & wallet"
              isActive={isPaymentsDashboardActive}
              onClick={() => navigateToPatientView("payments")}
            />
          </SidebarCollapsibleItem>
          
          <SidebarCollapsibleItem 
            icon={<ShoppingBag className={`${iconSize}`} />}
            label="Orders"
            isOpen={isOrdersOpen}
            isActive={isOrdersActive}
            onOpenChange={(isOpen) => setIsOrdersOpen(isOpen)}
          >
            <SidebarSubItem
              icon={<ShoppingBag className={`${subIconSize}`} />}
              label="My Orders"
              isActive={view === "orders" && ordersTab === "orders"}
              onClick={() => navigateToPatientView("orders", "orders", "ordersTab")}
            />
            <SidebarSubItem
              icon={<CreditCard className={`${subIconSize}`} />}
              label="Payments"
              isActive={view === "orders" && ordersTab === "payments"}
              onClick={() => navigateToPatientView("orders", "payments", "ordersTab")}
            />
          </SidebarCollapsibleItem>
          
          <SidebarCollapsibleItem 
            icon={<Pill className={`${iconSize}`} />}
            label="Prescriptions"
            isOpen={isPrescriptionsOpen}
            isActive={isPrescriptionsActive}
            onOpenChange={(isOpen) => setIsPrescriptionsOpen(isOpen)}
          >
            <SidebarSubItem
              icon={<Pill className={`${subIconSize}`} />}
              label="E-prescriptions"
              isActive={isElectronicPrescriptionsActive}
              onClick={() => navigateToPatientView("prescriptions")}
            />
            <SidebarSubItem
              icon={<Upload className={`${subIconSize}`} />}
              label="Uploaded prescriptions"
              isActive={isUploadedPrescriptionsActive}
              onClick={() => navigateToPatientView("uploaded-prescriptions")}
            />
          </SidebarCollapsibleItem>
          
          <SidebarItem
            icon={<Video className={`${iconSize}`} />}
            label="Consultations"
            isActive={view === "consultations" || view === "teleconsultations"}
            onClick={() => navigateToPatientView("consultations")}
          />
          <SidebarItem
            icon={<MessageSquare className={`${iconSize}`} />}
            label="Messages"
            isActive={view === "messages"}
            onClick={() => navigateToPatientView("messages")}
          />
          <SidebarItem
            icon={<ImageIcon className={`${iconSize}`} />}
            label="Medical imaging"
            isActive={view === "medical-imaging"}
            onClick={() => navigateToPatientView("medical-imaging")}
          />
          <SidebarItem
            icon={<Mails className={`${iconSize}`} />}
            label="Referral letters"
            isActive={view === "referral-letters"}
            onClick={() => navigateToPatientView("referral-letters")}
          />
          <SidebarItem
            icon={<Share className={`${iconSize}`} />}
            label="Loyalty / referral"
            isActive={location.pathname === "/referral"}
            onClick={() => navigate('/referral')}
          />
          
          <SidebarCollapsibleItem 
            icon={<UserCircle className={`${iconSize}`} />}
            label="Profile"
            isOpen={isProfileOpen}
            isActive={isProfileActive}
            onOpenChange={(isOpen) => setIsProfileOpen(isOpen)}
          >
            <SidebarSubItem
              icon={<UserCircle className={`${subIconSize}`} />}
              label="Personal Info"
              isActive={view === "profile" && profileTab === "personal"}
              onClick={() => navigateToPatientView("profile", "personal", "profileTab")}
            />
            <SidebarSubItem
              icon={<MapPin className={`${subIconSize}`} />}
              label="Addresses"
              isActive={view === "profile" && profileTab === "addresses"}
              onClick={() => navigateToPatientView("profile", "addresses", "profileTab")}
            />
            <SidebarSubItem
              icon={<CreditCard className={`${subIconSize}`} />}
              label="Payment Methods"
              isActive={view === "profile" && profileTab === "payment"}
              onClick={() => navigateToPatientView("profile", "payment", "profileTab")}
            />
            <SidebarSubItem
              icon={<Heart className={`${subIconSize}`} />}
              label="Default Pharmacy"
              isActive={view === "profile" && profileTab === "pharmacy"}
              onClick={() => navigateToPatientView("profile", "pharmacy", "profileTab")}
            />
            <SidebarSubItem
              icon={<Users className={`${subIconSize}`} />}
              label="My Doctor"
              isActive={view === "profile" && profileTab === "doctor"}
              onClick={() => navigateToPatientView("profile", "doctor", "profileTab")}
            />
            <SidebarSubItem
              icon={<Users className={`${subIconSize}`} />}
              label="Next of Kin"
              isActive={view === "profile" && profileTab === "nextofkin"}
              onClick={() => navigateToPatientView("profile", "nextofkin", "profileTab")}
            />
          </SidebarCollapsibleItem>
        </SidebarSection>

        <div className="mt-8" />

        <SidebarSection title="Admin">
          <SidebarItem
            icon={<Settings className={`${iconSize}`} />}
            label="Settings"
            isActive={view === "settings"}
            onClick={() => navigateToPatientView("settings")}
          />
        </SidebarSection>
      </SidebarNavScrollArea>

      <SidebarUserMenu
        profile={profile}
        userRole="patient"
        fileInputRef={fileInputRef}
        handleAvatarClick={handleAvatarClick}
        handleLogout={handleLogout}
        navigateToProfile={navigateToProfile}
        navigateToBilling={navigateToBilling}
        navigateToUpgrade={navigateToUpgrade}
        handleFileChange={handleFileChange}
      />
    </aside>
  );
};

export default PatientSidebar;
