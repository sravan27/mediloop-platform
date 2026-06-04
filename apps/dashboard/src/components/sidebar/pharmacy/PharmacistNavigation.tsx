import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { isPharmacistLikeRole } from "@/utils/auth/professionalRoles";
import {
  Home,
  Store,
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
  Package,
  ClipboardList,
  Truck,
  Boxes,
  Pill,
  Search,
  ArrowRightLeft,
  Landmark,
  Wallet,
} from "lucide-react";
import { useSidebarNavigation } from "../hooks/useSidebarNavigation";
import SidebarSection from "../SidebarSection";
import SidebarLink from "../SidebarLink";
import SidebarCollapsibleItem from "../SidebarCollapsibleItem";
import SidebarSubItem from "../SidebarSubItem";
import {
  PHARMACY_OPERATIONAL_NAV,
  isPharmacyOperationalPath,
  pharmacyOperationalNavItemForPath,
} from "@/lib/navigation/pharmacyOperationalNav";

interface PharmacistNavigationProps {
  canViewProducts?: boolean;
  canEditProducts?: boolean;
  canManagePrescriptions?: boolean;
  canViewPrescriptions?: boolean;
}

const DASHBOARD_BASE = "/dashboard";

const PharmacistNavigation = ({
  canViewProducts = true,
  canViewPrescriptions = true,
}: PharmacistNavigationProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { userRole } = useAuth();
  const navRole =
    userRole && isPharmacistLikeRole(userRole) ? userRole : "pharmacist";
  const { navigateToLink, isLinkActive } = useSidebarNavigation(navRole);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isOperationsOpen, setIsOperationsOpen] = useState(false);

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

  const activeOperationsItem = pharmacyOperationalNavItemForPath(
    location.pathname,
  );
  const isOperationsActive = activeOperationsItem !== null;

  useEffect(() => {
    if (isPharmacyProfile) {
      setIsProfileOpen(true);
    }
  }, [isPharmacyProfile]);

  useEffect(() => {
    if (isPharmacyOperationalPath(location.pathname)) {
      setIsOperationsOpen(true);
    }
  }, [location.pathname]);

  const profileLink = (tab: string) =>
    `${DASHBOARD_BASE}?view=pharmacy&section=profile&profileTab=${encodeURIComponent(tab)}`;

  const handleDashboardClick = () => {
    navigate(`${DASHBOARD_BASE}?view=pharmacy&section=dashboard`, {
      state: { preserveAuth: true },
      replace: false,
    });
  };

  return (
    <>
      <SidebarSection title="PLATFORM">
        <SidebarLink
          icon={<Home className="h-4 w-4" />}
          label="Dashboard"
          onClick={handleDashboardClick}
          active={isPharmacyDashboardHome}
        />

        {canViewPrescriptions && (
          <>
            <SidebarLink
              icon={<FileText className="h-4 w-4" />}
              label="Prescription inbox"
              onClick={() =>
                navigate(PHARMACY_OPERATIONAL_NAV.prescriptionInbox.path)}
              active={
                activeOperationsItem === "prescriptionInbox" ||
                (location.pathname === DASHBOARD_BASE &&
                  location.search.includes("section=prescriptions"))
              }
            />
            <SidebarLink
              icon={<ArrowRightLeft className="h-4 w-4" />}
              label={PHARMACY_OPERATIONAL_NAV.transferRequests.label}
              onClick={() =>
                navigate(PHARMACY_OPERATIONAL_NAV.transferRequests.path)}
              active={activeOperationsItem === "transferRequests"}
            />
          </>
        )}

        <SidebarLink
          icon={<Users className="h-4 w-4" />}
          label="Patients"
          onClick={() =>
            navigateToLink("/dashboard?view=pharmacy&section=patients")}
          active={
            location.pathname === DASHBOARD_BASE &&
            location.search.includes("section=patients")
          }
        />

        <SidebarLink
          icon={<MessageSquare className="h-4 w-4" />}
          label="Messages"
          onClick={() =>
            navigateToLink("/dashboard?view=pharmacy&section=messages")}
          active={
            location.pathname === DASHBOARD_BASE &&
            location.search.includes("section=messages")
          }
        />

        <SidebarCollapsibleItem
          icon={<Boxes className="h-4 w-4" />}
          label="Operations"
          isOpen={isOperationsOpen}
          isActive={isOperationsActive}
          onOpenChange={setIsOperationsOpen}
        >
          <SidebarSubItem
            icon={<Pill className="h-4 w-4" />}
            label={PHARMACY_OPERATIONAL_NAV.medicationCatalog.label}
            isActive={activeOperationsItem === "medicationCatalog"}
            onClick={() => {
              setIsOperationsOpen(true);
              navigate(PHARMACY_OPERATIONAL_NAV.medicationCatalog.path);
            }}
          />
          <SidebarSubItem
            icon={<Package className="h-4 w-4" />}
            label={PHARMACY_OPERATIONAL_NAV.inventory.label}
            isActive={activeOperationsItem === "inventory"}
            onClick={() => {
              setIsOperationsOpen(true);
              navigate(PHARMACY_OPERATIONAL_NAV.inventory.path);
            }}
          />
          {canViewProducts ? (
            <SidebarSubItem
              icon={<Store className="h-4 w-4" />}
              label={PHARMACY_OPERATIONAL_NAV.marketplaceProducts.label}
              isActive={activeOperationsItem === "marketplaceProducts"}
              onClick={() => {
                setIsOperationsOpen(true);
                navigate(PHARMACY_OPERATIONAL_NAV.marketplaceProducts.path);
              }}
            />
          ) : null}
          <SidebarSubItem
            icon={<ClipboardList className="h-4 w-4" />}
            label={PHARMACY_OPERATIONAL_NAV.reorderProposals.label}
            isActive={activeOperationsItem === "reorderProposals"}
            onClick={() => {
              setIsOperationsOpen(true);
              navigate(PHARMACY_OPERATIONAL_NAV.reorderProposals.path);
            }}
          />
          <SidebarSubItem
            icon={<Search className="h-4 w-4" />}
            label={PHARMACY_OPERATIONAL_NAV.findSuppliers.label}
            isActive={activeOperationsItem === "findSuppliers"}
            onClick={() => {
              setIsOperationsOpen(true);
              navigate(PHARMACY_OPERATIONAL_NAV.findSuppliers.path);
            }}
          />
          <SidebarSubItem
            icon={<Truck className="h-4 w-4" />}
            label={PHARMACY_OPERATIONAL_NAV.supplierOrders.label}
            isActive={activeOperationsItem === "supplierOrders"}
            onClick={() => {
              setIsOperationsOpen(true);
              navigate(PHARMACY_OPERATIONAL_NAV.supplierOrders.path);
            }}
          />
        </SidebarCollapsibleItem>

        <SidebarCollapsibleItem
          icon={<User className="h-4 w-4" />}
          label="Profile"
          isOpen={isProfileOpen}
          isActive={isPharmacyProfile}
          onOpenChange={setIsProfileOpen}
        >
          <SidebarSubItem
            icon={<User className="h-4 w-4" />}
            label="Personal Details"
            isActive={isPharmacyProfile && profileTab === "personal"}
            onClick={() => {
              setIsProfileOpen(true);
              navigate(profileLink("personal"));
            }}
          />
          <SidebarSubItem
            icon={<MapPin className="h-4 w-4" />}
            label="Addresses"
            isActive={isPharmacyProfile && profileTab === "addresses"}
            onClick={() => {
              setIsProfileOpen(true);
              navigate(profileLink("addresses"));
            }}
          />
          <SidebarSubItem
            icon={<Heart className="h-4 w-4" />}
            label="Next of Kin"
            isActive={isPharmacyProfile && profileTab === "nextofkin"}
            onClick={() => {
              setIsProfileOpen(true);
              navigate(profileLink("nextofkin"));
            }}
          />
          <SidebarSubItem
            icon={<Wallet className="h-4 w-4" />}
            label="Payout setup"
            isActive={isPharmacyProfile && profileTab === "payout-setup"}
            onClick={() => {
              setIsProfileOpen(true);
              navigate(profileLink("payout-setup"));
            }}
          />
          <SidebarSubItem
            icon={<Landmark className="h-4 w-4" />}
            label="National billing (LU)"
            isActive={isPharmacyProfile && profileTab === "national-billing"}
            onClick={() => {
              setIsProfileOpen(true);
              navigate(profileLink("national-billing"));
            }}
          />
          <SidebarSubItem
            icon={<GraduationCap className="h-4 w-4" />}
            label="Qualifications"
            isActive={isPharmacyProfile && profileTab === "qualifications"}
            onClick={() => {
              setIsProfileOpen(true);
              navigate(profileLink("qualifications"));
            }}
          />
          <SidebarSubItem
            icon={<FileSignature className="h-4 w-4" />}
            label="Stamp & Signature"
            isActive={isPharmacyProfile && profileTab === "stamp"}
            onClick={() => {
              setIsProfileOpen(true);
              navigate(profileLink("stamp"));
            }}
          />
        </SidebarCollapsibleItem>

        <SidebarLink
          icon={<Gift className="h-4 w-4" />}
          label="Referrals"
          onClick={() => navigateToLink("/referral")}
          active={location.pathname === "/referral"}
        />
      </SidebarSection>

      <div className="mt-8">
        <SidebarSection title="SETTINGS">
          <SidebarLink
            icon={<Settings className="h-4 w-4" />}
            label="Settings"
            onClick={() =>
              navigateToLink("/dashboard?view=pharmacy&section=settings")}
            active={
              location.pathname === DASHBOARD_BASE &&
              location.search.includes("section=settings")
            }
          />
        </SidebarSection>
      </div>
    </>
  );
};

export default PharmacistNavigation;
