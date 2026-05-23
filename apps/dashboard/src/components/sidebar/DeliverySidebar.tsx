/**
 * Delivery partner sidebar — same chrome as pharmacy (brand, nav, user menu).
 * Operational routes stay under /delivery/*; content uses UnifiedLayoutTemplate.
 */

import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { useEffectiveWorkspaceRole } from "@/hooks/auth/useEffectiveWorkspaceRole";
import SidebarBrand from "./SidebarBrand";
import SidebarUserMenu from "./SidebarUserMenu";
import { useSidebarLogout } from "./hooks/useSidebarLogout";
import { useSidebarUserProfile } from "./hooks/useSidebarUserProfile";
import DeliveryNavigation from "./delivery/DeliveryNavigation";
import { SidebarNavScrollArea } from "./SidebarNavScrollArea";
import ProfessionalDashboardModeToggle from "./ProfessionalDashboardModeToggle";
import { chatAppSidebarShellClass } from "@/lib/chatAppChrome";
import { cn } from "@/lib/utils";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";
import { isDeliveryLikeRole } from "@/utils/auth/professionalRoles";

const DeliverySidebar = () => {
  const { profile, userRole: authRole } = useAuth();
  const { role: effectiveRole } = useEffectiveWorkspaceRole();
  const navigate = useNavigate();

  const {
    fileInputRef,
    handleAvatarClick,
    handleFileChange,
  } = useSidebarUserProfile(profile);

  const { handleLogout } = useSidebarLogout();

  const roleForNav =
    effectiveRole && isDeliveryLikeRole(effectiveRole)
      ? effectiveRole
      : authRole && isDeliveryLikeRole(authRole)
        ? authRole
        : "delivery_courier";

  const navigateToDeliveryHome = () => {
    navigate(
      getDashboardRouteByRole(roleForNav, profile?.dashboard_route ?? null),
      { state: { preserveAuth: true }, replace: false },
    );
  };

  const navigateToAccount = () => {
    navigate("/account", {
      state: { showHeader: false, preserveAuth: true },
      replace: false,
    });
  };

  const navigateToBilling = () => {
    navigate("/billing-details", {
      state: { preserveAuth: true, showHeader: false },
      replace: false,
    });
  };

  const navigateToUpgrade = () => {
    navigate("/upgrade", { state: { preserveAuth: true }, replace: false });
  };

  const navigateToReferral = () => {
    navigate("/referral", { state: { preserveAuth: true }, replace: false });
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
        <DeliveryNavigation roleForNav={roleForNav} />
      </SidebarNavScrollArea>

      <SidebarUserMenu
        profile={profile}
        userRole={roleForNav}
        fileInputRef={fileInputRef}
        handleAvatarClick={handleAvatarClick}
        handleLogout={handleLogout}
        handleFileChange={handleFileChange}
        navigateToProfile={navigateToAccount}
        navigateToAccount={navigateToAccount}
        navigateToPharmacyDashboard={navigateToDeliveryHome}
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

export default DeliverySidebar;
