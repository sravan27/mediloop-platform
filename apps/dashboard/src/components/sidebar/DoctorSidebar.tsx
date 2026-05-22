
import React from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import { useNavigate, useLocation } from "react-router-dom";
import SidebarBrand from "./SidebarBrand";
import SidebarUserMenu from "./SidebarUserMenu";
import { useSidebarLogout } from "./hooks/useSidebarLogout";
import { useSidebarUserProfile } from "./hooks/useSidebarUserProfile";
import DoctorPlatformSection from "./doctor/DoctorPlatformSection";
import DoctorAdminSection from "./doctor/DoctorAdminSection";
import { SidebarNavScrollArea } from "./SidebarNavScrollArea";
import ProfessionalDashboardModeToggle from "./ProfessionalDashboardModeToggle";
import { chatAppSidebarShellClass } from "@/lib/chatAppChrome";
import { cn } from "@/lib/utils";

interface DoctorSidebarProps {
  canPrescribe?: boolean;
  canManageStaff?: boolean;
  canViewPrescriptions?: boolean;
}

const DoctorSidebar = ({
  canPrescribe = false,
  canManageStaff = false,
  canViewPrescriptions = false
}: DoctorSidebarProps) => {
  const { profile, userRole: authRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { handleLogout } = useSidebarLogout();

  const {
    fileInputRef,
    handleAvatarClick,
    handleFileChange
  } = useSidebarUserProfile(profile);
  
  // Add navigation handlers for billing and upgrade
  const navigateToBilling = () => {
    navigate('/billing-details');
  };
  
  const navigateToUpgrade = () => {
    navigate('/upgrade');
  };

  // Add Doctor Profile navigation handler
  const navigateToDoctorProfile = () => {
    navigate('/doctor/profile');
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
        <DoctorPlatformSection
          canPrescribe={canPrescribe}
          canViewPrescriptions={canViewPrescriptions}
        />
        <div className="mt-4" />
        <DoctorAdminSection />
      </SidebarNavScrollArea>
      <SidebarUserMenu
        profile={profile}
        userRole={profile?.role ?? authRole ?? "doctor"}
        fileInputRef={fileInputRef}
        handleAvatarClick={handleAvatarClick}
        handleLogout={handleLogout}
        handleFileChange={handleFileChange}
        navigateToBilling={navigateToBilling}
        navigateToUpgrade={navigateToUpgrade}
        navigateToDoctorProfile={navigateToDoctorProfile}
      />
      <div className="shrink-0 border-t border-slate-100/80 bg-white px-3 pb-4 pt-2">
        <ProfessionalDashboardModeToggle />
      </div>
    </aside>
  );
};

export default DoctorSidebar;
