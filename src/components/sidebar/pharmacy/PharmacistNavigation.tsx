
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { isPharmacistLikeRole } from "@/utils/auth/professionalRoles";
import {
  Home,
  ShoppingCart,
  FileText,
  Users,
  Settings,
  Gift,
  User,
  MapPin,
  Heart,
  GraduationCap,
  FileSignature,
  MessageSquare,
} from "lucide-react";
import { useSidebarNavigation } from "../hooks/useSidebarNavigation";
import SidebarSection from "../SidebarSection";
import SidebarLink from "../SidebarLink";

interface PharmacistNavigationProps {
  canViewProducts?: boolean;
  canEditProducts?: boolean;
  canManagePrescriptions?: boolean;
  canViewPrescriptions?: boolean;
}

const PharmacistNavigation = ({
  canViewProducts = true,
  canEditProducts = false,
  canManagePrescriptions = false,
  canViewPrescriptions = true
}: PharmacistNavigationProps) => {
  const DASHBOARD_BASE = "/dashboard";
  const navigate = useNavigate();
  const location = useLocation();
  const { userRole } = useAuth();
  const navRole =
    userRole && isPharmacistLikeRole(userRole) ? userRole : "pharmacist";
  const { 
    navigateToLink,
    isLinkActive
  } = useSidebarNavigation(navRole);

  const handleDashboardClick = () => {
    navigate(`${DASHBOARD_BASE}?view=pharmacy&section=dashboard`, {
      state: { preserveAuth: true },
      replace: false
    });
  };

  const dashboardSearch = new URLSearchParams(location.search);
  const dashboardSection = dashboardSearch.get("section");
  const profileTab = dashboardSearch.get("profileTab") || "personal";
  const isPharmacyDashboardHome =
    location.pathname === DASHBOARD_BASE &&
    (dashboardSection === null ||
      dashboardSection === "" ||
      dashboardSection === "dashboard");

  const isPharmacyProfile =
    location.pathname === DASHBOARD_BASE &&
    dashboardSearch.get("view") === "pharmacy" &&
    dashboardSection === "profile";

  const profileLink = (tab: string) =>
    `${DASHBOARD_BASE}?view=pharmacy&section=profile&profileTab=${encodeURIComponent(tab)}`;

  return (
    <>
      <SidebarSection title="PLATFORM">
        <SidebarLink
          icon={<Home className="h-4 w-4" />}
          label="Dashboard"
          onClick={handleDashboardClick}
          active={isPharmacyDashboardHome}
        />

        {canViewProducts && (
          <SidebarLink
            icon={<ShoppingCart className="h-4 w-4" />}
            label="Products"
            onClick={() => navigateToLink('/products')}
            active={isLinkActive('/products')}
          />
        )}
        
        {canViewPrescriptions && (
          <SidebarLink
            icon={<FileText className="h-4 w-4" />}
            label="Prescriptions"
            onClick={() => navigateToLink('/dashboard?view=pharmacy&section=prescriptions')}
            active={location.pathname === DASHBOARD_BASE && location.search.includes('section=prescriptions')}
          />
        )}
        
        <SidebarLink
          icon={<Users className="h-4 w-4" />}
          label="Patients"
          onClick={() => navigateToLink('/dashboard?view=pharmacy&section=patients')}
          active={location.pathname === DASHBOARD_BASE && location.search.includes('section=patients')}
        />

        <SidebarLink
          icon={<MessageSquare className="h-4 w-4" />}
          label="Messages"
          onClick={() => navigateToLink('/dashboard?view=pharmacy&section=messages')}
          active={
            location.pathname === DASHBOARD_BASE &&
            location.search.includes('section=messages')
          }
        />

        <SidebarSection title="Your profile">
          <SidebarLink
            icon={<User className="h-4 w-4" />}
            label="Personal details"
            onClick={() => navigate(profileLink("personal"))}
            active={isPharmacyProfile && profileTab === "personal"}
          />
          <SidebarLink
            icon={<MapPin className="h-4 w-4" />}
            label="Addresses"
            onClick={() => navigate(profileLink("addresses"))}
            active={isPharmacyProfile && profileTab === "addresses"}
          />
          <SidebarLink
            icon={<Heart className="h-4 w-4" />}
            label="Next of kin"
            onClick={() => navigate(profileLink("nextofkin"))}
            active={isPharmacyProfile && profileTab === "nextofkin"}
          />
          <SidebarLink
            icon={<GraduationCap className="h-4 w-4" />}
            label="Qualifications"
            onClick={() => navigate(profileLink("qualifications"))}
            active={isPharmacyProfile && profileTab === "qualifications"}
          />
          <SidebarLink
            icon={<FileSignature className="h-4 w-4" />}
            label="Stamp & signature"
            onClick={() => navigate(profileLink("stamp"))}
            active={isPharmacyProfile && profileTab === "stamp"}
          />
        </SidebarSection>

        <SidebarLink
          icon={<Gift className="h-4 w-4" />}
          label="Referrals"
          onClick={() => navigateToLink('/referral')}
          active={location.pathname === '/referral'}
        />
      </SidebarSection>

      <div className="mt-8">
        <SidebarSection title="SETTINGS">
          <SidebarLink
            icon={<Settings className="h-4 w-4" />}
            label="Settings"
            onClick={() => navigateToLink('/dashboard?view=pharmacy&section=settings')}
            active={location.pathname === DASHBOARD_BASE && location.search.includes('section=settings')}
          />
        </SidebarSection>
      </div>
    </>
  );
};

export default PharmacistNavigation;
