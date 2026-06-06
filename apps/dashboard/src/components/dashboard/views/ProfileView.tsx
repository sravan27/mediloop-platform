
import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";

// Import the components for each section
import PersonalDetails from "@/components/settings/PersonalDetails";
import AddressManagement from "@/components/settings/AddressManagement";
import PharmacySelection from "@/components/settings/PharmacySelection";
import DoctorManagement from "@/components/settings/DoctorManagement";
import NextOfKinManagement from "@/components/settings/NextOfKinManagement";
import PaymentMethodsSettings from "@/components/settings/PaymentMethodsSettings";
import NationalBillingSettings from "@/components/settings/NationalBillingSettings";
import PayoutSetupSettings from "@/components/settings/PayoutSetupSettings";
import DoctorWorkplaceSelection from "@/components/doctor/DoctorWorkplaceSelection";
import { QualificationsSection } from "@/components/settings/profile/QualificationsSection";
import { ProfessionalStampSignatureProfilePreview } from "@/components/settings/profile/ProfessionalStampSignatureProfilePreview";
import { UserRole } from "@/types/role";

interface ProfileViewProps {
  activeTab: string;
  userRole: string | null;
}

/** Keeps profile tab content readable — full-width cards felt too wide on large screens. */
const PROFILE_CONTENT_MAX_WIDTH = "mx-auto w-full max-w-4xl";

function ProfileTabCard({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-white shadow rounded-lg p-6 ${className ?? ""}`.trim()}>
      {title ? <h2 className="text-xl font-semibold mb-4">{title}</h2> : null}
      {children}
    </div>
  );
}

const ProfileView: React.FC<ProfileViewProps> = ({ activeTab, userRole }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();
  const [searchParams] = useSearchParams();

  // Handle tab change
  const handleTabChange = (value: string) => {
    console.log("ProfileView: Tab changed to:", value);
    
    // Handle different URL patterns based on the location and role
    if (userRole === "doctor") {
      // For doctors, use section parameter
      navigate(`/dashboard?section=profile&profileTab=${value}`);
    } else if (location.pathname === "/dashboard" && searchParams.get("view") === "pharmacy") {
      // For pharmacist view within dashboard
      navigate(`/dashboard?view=pharmacy&section=profile&profileTab=${value}`);
    } else {
      // For regular dashboard profile view
      navigate(`/dashboard?view=profile&profileTab=${value}`);
    }
  };

  // Get role-specific tabs configuration
  const getTabs = () => {
    // Common tabs for all users
    const commonTabs = [
      { id: 'personal', label: 'Personal Info' },
      { id: 'addresses', label: 'Addresses' },
      { id: 'nextofkin', label: 'Next of Kin' }
    ];
    
    // Role-specific additional tabs
    switch (userRole) {
      case 'patient':
        return [
          ...commonTabs,
          { id: 'pharmacy', label: 'Default Pharmacy' },
          { id: 'doctor', label: 'My Doctor' }
        ];
      case "doctor":
        return [
          ...commonTabs,
          { id: "payout-setup", label: "Payout setup" },
          { id: "national-billing", label: "National billing (LU)" },
          { id: "qualifications", label: "Qualifications" },
          { id: "stamp", label: "Stamp & Signature" },
          { id: "workplace", label: "Workplace" },
        ];
      case "pharmacist":
      case "pharmacy_owner":
        return [
          ...commonTabs,
          { id: "payout-setup", label: "Payout setup" },
          { id: "national-billing", label: "National billing (LU)" },
          { id: "qualifications", label: "Qualifications" },
          { id: "stamp", label: "Stamp & Signature" },
        ];
      case 'superadmin':
        return [
          ...commonTabs,
          { id: 'admin', label: 'Admin Settings' }
        ];
      default:
        return commonTabs;
    }
  };

  const tabs = getTabs();

  // Determine which tab should be active or use the first tab as default
  const currentActiveTab = activeTab || tabs[0].id;
  
  console.log("ProfileView: Current active tab:", currentActiveTab, "for role:", userRole);

  return (
    <div className={`space-y-6 ${PROFILE_CONTENT_MAX_WIDTH}`}>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
        <p className="text-muted-foreground">
          Your personal information should be kept up to date to ensure the best service experience.
        </p>
      </div>

      <Tabs defaultValue={currentActiveTab} value={currentActiveTab} onValueChange={handleTabChange}>
        <TabsList>
          {tabs.map(tab => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        
        <TabsContent value="personal" className="mt-4">
          <ProfileTabCard title="Personal Information">
            <PersonalDetails />
          </ProfileTabCard>
        </TabsContent>

        <TabsContent value="addresses" className="mt-4">
          <ProfileTabCard title="My Addresses">
            <AddressManagement />
          </ProfileTabCard>
        </TabsContent>

        {userRole === "patient" && (
          <TabsContent value="payment" className="mt-4">
            <ProfileTabCard title="Payment Methods">
              <PaymentMethodsSettings />
            </ProfileTabCard>
          </TabsContent>
        )}

        {userRole === "patient" && (
          <TabsContent value="pharmacy" className="mt-4">
            <ProfileTabCard title="Default Pharmacy">
              <PharmacySelection />
            </ProfileTabCard>
          </TabsContent>
        )}

        {userRole === "patient" && (
          <TabsContent value="doctor" className="mt-4">
            <ProfileTabCard title="My Doctor">
              <DoctorManagement />
            </ProfileTabCard>
          </TabsContent>
        )}

        <TabsContent value="nextofkin" className="mt-4">
          <ProfileTabCard title="Next of Kin">
            <NextOfKinManagement />
          </ProfileTabCard>
        </TabsContent>

        {(userRole === "doctor" || userRole === "pharmacist" || userRole === "pharmacy_owner") && (
          <TabsContent value="payout-setup" className="mt-4">
            <ProfileTabCard title="Payout setup">
              <PayoutSetupSettings />
            </ProfileTabCard>
          </TabsContent>
        )}

        {(userRole === "doctor" || userRole === "pharmacist" || userRole === "pharmacy_owner") && (
          <TabsContent value="national-billing" className="mt-4">
            <ProfileTabCard title="National billing (Luxembourg)">
              <NationalBillingSettings />
            </ProfileTabCard>
          </TabsContent>
        )}

        {(userRole === "doctor" || userRole === "pharmacist" || userRole === "pharmacy_owner") && (
          <TabsContent value="qualifications" className="mt-4">
            <ProfileTabCard>
              <QualificationsSection
                role={userRole === "doctor" ? "doctor" : "pharmacist"}
                variant="summary"
              />
            </ProfileTabCard>
          </TabsContent>
        )}

        {(userRole === "doctor" || userRole === "pharmacist" || userRole === "pharmacy_owner") && (
          <TabsContent value="stamp" className="mt-4">
            <ProfileTabCard className="space-y-4">
              <h2 className="text-xl font-semibold">Stamp &amp; signature</h2>
              <ProfessionalStampSignatureProfilePreview
                userRole={userRole === "doctor" ? UserRole.Doctor : UserRole.Pharmacist}
              />
            </ProfileTabCard>
          </TabsContent>
        )}

        {userRole === "doctor" && (
          <TabsContent value="workplace" className="mt-4">
            <ProfileTabCard title="Workplace Selection">
              <DoctorWorkplaceSelection />
            </ProfileTabCard>
          </TabsContent>
        )}

        {userRole === "superadmin" && (
          <TabsContent value="admin" className="mt-4">
            <ProfileTabCard title="Admin Settings">
              <p>Administrative settings will be displayed here.</p>
            </ProfileTabCard>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};

export default ProfileView;
