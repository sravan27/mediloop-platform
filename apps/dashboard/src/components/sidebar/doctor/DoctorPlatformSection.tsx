import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import {
  Home,
  MessageSquare,
  Users,
  FileText,
  HeartPulse,
  ShoppingBag,
  CreditCard,
  Video,
  Calendar,
  Share,
  Mails,
  ImageIcon,
  MapPin,
  Heart,
  GraduationCap,
  FileSignature,
  Briefcase,
  Landmark,
  Wallet,
} from "lucide-react";
import SidebarItem from "../SidebarItem";
import SidebarCollapsibleItem from "../SidebarCollapsibleItem";
import SidebarSubItem from "../SidebarSubItem";
import { useSidebarNavigation } from "@/hooks/sidebar/useSidebarNavigation";
import SidebarSection from "../SidebarSection";

interface DoctorPlatformSectionProps {
  canPrescribe?: boolean;
  canViewPrescriptions?: boolean;
}

const DoctorPlatformSection = ({ 
  canPrescribe = false,
  canViewPrescriptions = false
}: DoctorPlatformSectionProps) => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const section = searchParams.get("section") || "dashboard";
  const ordersTab = searchParams.get("ordersTab") || "orders";
  const onNewDoctorHome = location.pathname === "/doctor/doctor-dashboard";

  const {
    isOrdersOpen,
    setIsOrdersOpen,
    isConsultationsOpen,
    setIsConsultationsOpen,
    isProfileOpen,
    setIsProfileOpen,
    navigateToLink,
    isSectionActive
  } = useSidebarNavigation("doctor");

  useEffect(() => {
    if (section === "profile") {
      setIsProfileOpen(true);
    }
  }, [section, setIsProfileOpen]);
  
  return (
    <div className="flex flex-col space-y-1">
      <div className="mb-4" /> {/* Reduced margin to mb-4 before PLATFORM header */}
      <SidebarSection title="PLATFORM">
        <div className="mb-2" /> {/* Restored margin between PLATFORM header and Dashboard */}
        
        <SidebarItem
          icon={<Home className="w-5 h-5 mr-3" />}
          label="Dashboard"
          isActive={onNewDoctorHome || (location.pathname === "/dashboard" && section === "dashboard")}
          onClick={() => navigateToLink("/doctor/doctor-dashboard")}
        />
        
        <SidebarItem
          icon={<Users className="w-5 h-5 mr-3" />}
          label="Patients"
          isActive={section === "patients"}
          onClick={() => navigateToLink("?section=patients")}
        />
        <SidebarItem
          icon={<MessageSquare className="w-5 h-5 mr-3" />}
          label="Messages"
          isActive={section === "messages"}
          onClick={() => navigateToLink("/dashboard?section=messages")}
        />
        
        {/* Profile Section */}
        <SidebarCollapsibleItem
          icon={<Users className="w-5 h-5 mr-3" />}
          label="Profile"
          isOpen={isProfileOpen}
          isActive={section === "profile"}
          onOpenChange={(isOpen) => setIsProfileOpen(isOpen)}
        >
          <SidebarSubItem
            icon={<Users className="w-4 h-4 mr-3" />}
            label="Personal Details"
            isActive={section === "profile" && searchParams.get("profileTab") === "personal"}
            onClick={() => {
              setIsProfileOpen(true);
              navigateToLink("?section=profile&profileTab=personal");
            }}
          />
          <SidebarSubItem
            icon={<MapPin className="w-4 h-4 mr-3" />}
            label="Addresses"
            isActive={section === "profile" && searchParams.get("profileTab") === "addresses"}
            onClick={() => {
              setIsProfileOpen(true);
              navigateToLink("?section=profile&profileTab=addresses");
            }}
          />
          <SidebarSubItem
            icon={<Heart className="w-4 h-4 mr-3" />}
            label="Next of Kin"
            isActive={section === "profile" && searchParams.get("profileTab") === "nextofkin"}
            onClick={() => {
              setIsProfileOpen(true);
              navigateToLink("?section=profile&profileTab=nextofkin");
            }}
          />
          <SidebarSubItem
            icon={<Wallet className="w-4 h-4 mr-3" />}
            label="Payout setup"
            isActive={section === "profile" && searchParams.get("profileTab") === "payout-setup"}
            onClick={() => {
              setIsProfileOpen(true);
              navigateToLink("?section=profile&profileTab=payout-setup");
            }}
          />
          <SidebarSubItem
            icon={<Landmark className="w-4 h-4 mr-3" />}
            label="National billing (LU)"
            isActive={section === "profile" && searchParams.get("profileTab") === "national-billing"}
            onClick={() => {
              setIsProfileOpen(true);
              navigateToLink("?section=profile&profileTab=national-billing");
            }}
          />
          <SidebarSubItem
            icon={<GraduationCap className="w-4 h-4 mr-3" />}
            label="Qualifications"
            isActive={section === "profile" && searchParams.get("profileTab") === "qualifications"}
            onClick={() => {
              setIsProfileOpen(true);
              navigateToLink("?section=profile&profileTab=qualifications");
            }}
          />
          <SidebarSubItem
            icon={<FileSignature className="w-4 h-4 mr-3" />}
            label="Stamp & Signature"
            isActive={section === "profile" && searchParams.get("profileTab") === "stamp"}
            onClick={() => {
              setIsProfileOpen(true);
              navigateToLink("?section=profile&profileTab=stamp");
            }}
          />
          <SidebarSubItem
            icon={<Briefcase className="w-4 h-4 mr-3" />}
            label="Workplace"
            isActive={section === "profile" && searchParams.get("profileTab") === "workplace"}
            onClick={() => {
              setIsProfileOpen(true);
              navigateToLink("?section=profile&profileTab=workplace");
            }}
          />
        </SidebarCollapsibleItem>
        
        {/* Orders Section */}
        <SidebarCollapsibleItem
          icon={<ShoppingBag className="w-5 h-5 mr-3" />}
          label="Orders"
          isOpen={isOrdersOpen}
          isActive={section === "orders"}
          onOpenChange={(isOpen) => setIsOrdersOpen(isOpen)}
        >
          <SidebarSubItem
            icon={<ShoppingBag className="w-4 h-4 mr-3" />}
            label="Orders"
            isActive={section === "orders" && ordersTab === "orders"}
            onClick={() => navigateToLink("?section=orders&ordersTab=orders")}
          />
          <SidebarSubItem
            icon={<CreditCard className="w-4 h-4 mr-3" />}
            label="Payments"
            isActive={section === "orders" && ordersTab === "payments"}
            onClick={() => navigateToLink("?section=orders&ordersTab=payments")}
          />
        </SidebarCollapsibleItem>
        
        {/* Consultations Section */}
        <SidebarCollapsibleItem
          icon={<HeartPulse className="w-5 h-5 mr-3" />}
          label="Consultations"
          isOpen={isConsultationsOpen}
          isActive={section === "teleconsultations" || section === "appointments"}
          onOpenChange={(isOpen) => setIsConsultationsOpen(isOpen)}
        >
          <SidebarSubItem
            icon={<Video className="w-4 h-4 mr-3" />}
            label="Teleconsultations"
            isActive={section === "teleconsultations"}
            onClick={() => navigateToLink("?section=teleconsultations")}
          />
          <SidebarSubItem
            icon={<Calendar className="w-4 h-4 mr-3" />}
            label="Appointments"
            isActive={section === "appointments"}
            onClick={() => navigateToLink("?section=appointments")}
          />
        </SidebarCollapsibleItem>
        
        <SidebarItem
          icon={<Mails className="w-5 h-5 mr-3" />}
          label="Referral letters"
          isActive={section === "referral-letters"}
          onClick={() => navigateToLink("?section=referral-letters")}
        />
        <SidebarItem
          icon={<ImageIcon className="w-5 h-5 mr-3" />}
          label="Medical imaging"
          isActive={section === "medical-imaging"}
          onClick={() => navigateToLink("?section=medical-imaging")}
        />
        <SidebarItem
          icon={<Share className="w-5 h-5 mr-3" />}
          label="Loyalty / referral"
          isActive={location.pathname === "/referral"}
          onClick={() => navigateToLink("/referral")}
        />
        
        {(canViewPrescriptions || canPrescribe) && (
          <>
            <SidebarItem
              icon={<FileText className="w-5 h-5 mr-3" />}
              label="Prescriptions"
              isActive={location.pathname.startsWith("/prescriptions")}
              onClick={() => navigateToLink("/prescriptions")}
            />
            <SidebarItem
              icon={<HeartPulse className="w-5 h-5 mr-3" />}
              label="Refill requests"
              isActive={location.pathname.startsWith("/doctor/refill-requests")}
              onClick={() => navigateToLink("/doctor/refill-requests")}
            />
          </>
        )}
      </SidebarSection>
    </div>
  );
};

export default DoctorPlatformSection;
