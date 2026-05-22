
import { useAuth } from "@/hooks/auth/useAuth";
import SidebarUserMenu from "./SidebarUserMenu";
import { PlatformSection } from "./sections/PlatformSection";
import { AdminSection } from "./sections/AdminSection";
import { useSidebarLogout } from "./hooks/useSidebarLogout";
import { useSidebarUserProfile } from "./hooks/useSidebarUserProfile";
import { useNavigate } from "react-router-dom";
import SidebarBrand from "./SidebarBrand";
import { chatAppSidebarShellClass } from "@/lib/chatAppChrome";
import { SidebarNavScrollArea } from "./SidebarNavScrollArea";
import { cn } from "@/lib/utils";
import { isPharmacistLikeRole } from "@/utils/auth/professionalRoles";

const UnifiedSidebar = () => {
  const { userRole, profile } = useAuth();
  const navigate = useNavigate();
  
  const { handleLogout } = useSidebarLogout();
  
  const {
    fileInputRef,
    handleAvatarClick,
    handleFileChange
  } = useSidebarUserProfile(profile);

  // Navigation handlers
  const navigateToPharmacyProfile = () => {
    console.log('Navigating to pharmacy profile from UnifiedSidebar');
    navigate('/pharmacy/profile');
  };
  
  const navigateToDoctorProfile = () => {
    console.log('Navigating to doctor profile from UnifiedSidebar');
    navigate('/doctor/profile');
  };
  
  const navigateToAccount = () => {
    console.log('Navigating to Account page from sidebar menu with no header');
    navigate('/account', { state: { showHeader: false } });
  };
  
  const navigateToBilling = () => {
    navigate('/dashboard?view=orders&ordersTab=payments');
  };
  
  const navigateToUpgrade = () => {
    navigate('/upgrade');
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
        <div className="px-0 mb-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider text-left">
            Platform
          </p>
        </div>
        <PlatformSection />
        
        <div className="mt-8" />
        
        <AdminSection />
      </SidebarNavScrollArea>
      
      <SidebarUserMenu
        profile={profile}
        userRole={userRole}
        fileInputRef={fileInputRef}
        handleAvatarClick={handleAvatarClick}
        handleLogout={handleLogout}
        navigateToAccount={navigateToAccount}
        navigateToBilling={navigateToBilling}
        navigateToUpgrade={navigateToUpgrade}
        navigateToPharmacyProfile={
          isPharmacistLikeRole(userRole) ? navigateToPharmacyProfile : undefined
        }
        navigateToDoctorProfile={userRole === 'doctor' ? navigateToDoctorProfile : undefined}
        handleFileChange={handleFileChange}
      />
    </aside>
  );
};

export default UnifiedSidebar;
