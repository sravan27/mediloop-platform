
import React from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import { useLocation, useNavigate } from "react-router-dom";
import SidebarBrand from "./SidebarBrand";
import SidebarUserMenu from "./SidebarUserMenu";
import { useSidebarLogout } from "./hooks/useSidebarLogout";
import { useSidebarUserProfile } from "./hooks/useSidebarUserProfile";
import PharmacistNavigation from "./pharmacy/PharmacistNavigation";
import { SidebarNavScrollArea } from "./SidebarNavScrollArea";
import ProfessionalDashboardModeToggle from "./ProfessionalDashboardModeToggle";
import { chatAppSidebarShellClass } from "@/lib/chatAppChrome";
import { cn } from "@/lib/utils";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";
import { isPharmacistLikeRole } from "@/utils/auth/professionalRoles";

interface PharmacistSidebarProps {
  canViewProducts?: boolean;
  canEditProducts?: boolean;
  canManageStaff?: boolean;
  canManagePrescriptions?: boolean;
  canViewPrescriptions?: boolean;
}

const PharmacistSidebar = ({
  canViewProducts = true,
  canEditProducts = false,
  canManageStaff = false,
  canManagePrescriptions = true,
  canViewPrescriptions = true
}: PharmacistSidebarProps) => {
  const { profile, userRole: authRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  
  const { 
    fileInputRef,
    handleAvatarClick,
    handleFileChange
  } = useSidebarUserProfile(profile);
  
  const { handleLogout } = useSidebarLogout();
  
  // Direct navigation functions
  const navigateToPharmacyProfile = () => {
    navigate('/pharmacy/profile', { 
      state: { preserveAuth: true },
      replace: false 
    });
  };

  const navigateToPharmacyDashboard = () => {
    const r = profile?.role ?? authRole;
    const roleForRoute =
      r && isPharmacistLikeRole(r) ? r : "pharmacist";
    navigate(
      getDashboardRouteByRole(roleForRoute, profile?.dashboard_route ?? null),
      {
        state: { preserveAuth: true },
        replace: false,
      },
    );
  };
  
  const navigateToBilling = () => {
    navigate('/billing-details', { 
      state: { preserveAuth: true, showHeader: false },
      replace: false 
    });
  };
  
  const navigateToUpgrade = () => {
    navigate('/upgrade', { 
      state: { preserveAuth: true },
      replace: false 
    });
  };

  const navigateToAccount = () => {
    navigate('/account', { 
      state: { showHeader: false, preserveAuth: true },
      replace: false 
    });
  };

  const navigateToReferral = () => {
    navigate("/referral", {
      state: { preserveAuth: true },
      replace: false,
    });
  };

  /** Same destination as “Pharmacy profile”; fills the generic “Profile” slot in the user menu. */
  const navigateToProfile = navigateToPharmacyProfile;
  
  return (
    <aside
      className={cn(
        "w-64 min-h-screen flex flex-col sticky top-0 h-screen overflow-hidden",
        chatAppSidebarShellClass,
      )}
    >
      <SidebarBrand />
      
      <SidebarNavScrollArea>
        <PharmacistNavigation
          canViewProducts={canViewProducts}
          canEditProducts={canEditProducts}
          canManagePrescriptions={canManagePrescriptions}
          canViewPrescriptions={true}
        />
      </SidebarNavScrollArea>
      
      <SidebarUserMenu
        profile={profile}
        userRole={profile?.role ?? authRole ?? "pharmacist"}
        fileInputRef={fileInputRef}
        handleAvatarClick={handleAvatarClick}
        handleLogout={handleLogout}
        handleFileChange={handleFileChange}
        navigateToProfile={navigateToProfile}
        navigateToAccount={navigateToAccount}
        navigateToPharmacyDashboard={navigateToPharmacyDashboard}
        navigateToBilling={navigateToBilling}
        navigateToUpgrade={navigateToUpgrade}
        navigateToReferral={navigateToReferral}
      />
      <div className="shrink-0 border-t border-slate-100/80 bg-white px-3 pb-4 pt-2">
        <ProfessionalDashboardModeToggle />
      </div>
    </aside>
  );
};

export default PharmacistSidebar;
