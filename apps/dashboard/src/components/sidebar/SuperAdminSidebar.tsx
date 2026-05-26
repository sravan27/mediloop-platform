import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import SidebarBrand from "./SidebarBrand";
import SidebarUserMenu from "./SidebarUserMenu";
import { useSidebarLogout } from "./hooks/useSidebarLogout";
import { useSidebarUserProfile } from "./hooks/useSidebarUserProfile";
import { SidebarNavScrollArea } from "./SidebarNavScrollArea";
import { SuperAdminPlatformSection } from "./superadmin/SuperAdminPlatformSection";
import { chatAppSidebarShellClass } from "@/lib/chatAppChrome";
import { cn } from "@/lib/utils";

const SuperAdminSidebar = () => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { handleLogout } = useSidebarLogout();
  const {
    fileInputRef,
    handleAvatarClick,
    handleFileChange,
  } = useSidebarUserProfile(profile);

  return (
    <aside
      className={cn(
        "w-64 min-h-screen flex flex-col sticky top-0 h-screen overflow-hidden",
        chatAppSidebarShellClass,
      )}
    >
      <SidebarBrand />
      <SidebarNavScrollArea>
        <SuperAdminPlatformSection />
      </SidebarNavScrollArea>
      <SidebarUserMenu
        profile={profile}
        userRole="superadmin"
        fileInputRef={fileInputRef}
        handleAvatarClick={handleAvatarClick}
        handleLogout={handleLogout}
        handleFileChange={handleFileChange}
        navigateToBilling={() => navigate("/superadmin/billing")}
        navigateToUpgrade={() => navigate("/upgrade")}
      />
    </aside>
  );
};

export default SuperAdminSidebar;
