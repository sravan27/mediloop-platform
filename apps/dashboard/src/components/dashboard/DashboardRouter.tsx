
import React, { useEffect } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import useDashboardParams from "@/hooks/dashboard/useDashboardParams";
import { useSearchParams } from "react-router-dom";
import { 
  ProfileView, 
  SettingsView, 
  OrdersView, 
  HomeView,
  PharmacyView,
  WorkplacesView
} from "@/components/dashboard/views";
import TeleconsultationsView from "@/components/dashboard/views/TeleconsultationsView";
import DoctorPatientView from "@/components/dashboard/views/doctor/DoctorPatientView";
import DoctorPrescriptionsView from "@/components/dashboard/views/doctor/DoctorPrescriptionsView";
import DoctorTeleconsultationsView from "@/components/dashboard/views/doctor/DoctorTeleconsultationsView";
import DoctorAppointmentsView from "@/components/dashboard/views/doctor/DoctorAppointmentsView";
import NotificationsView from "@/components/dashboard/views/NotificationsView";
import ReferralLetterWebWizard from "@/components/clinical/referral/ReferralLetterWebWizard";
import MedicalImagingWebPage from "@/components/clinical/imaging/MedicalImagingWebPage";
import ReferralLettersPatientList from "@/components/clinical/referral/ReferralLettersPatientList";
import MessagesWorkspace from "@/components/messages/MessagesWorkspace";
import PatientUploadedPrescriptionsView from "@/components/dashboard/views/PatientUploadedPrescriptionsView";
import PaymentsDashboardView from "@/components/dashboard/views/PaymentsDashboardView";
import { PatientElectronicPrescriptionsPageInner } from "@/pages/patient/prescriptions/PatientElectronicPrescriptionsPage";
import {
  isDoctorLikeRole,
  isPharmacistLikeRole,
} from "@/utils/auth/professionalRoles";

/** Sidebar / deep links that must stay on workspace UI even if `mode=patient` (marketplace). */
const PHARMACY_PROFESSIONAL_SECTIONS = new Set([
  "prescriptions",
  "patients",
  "orders",
  "settings",
  "profile",
  "notifications",
  "messages",
]);

interface DashboardRouterProps {
  userRole: string;
  forcePatientView?: boolean;
}

const DashboardRouter: React.FC<DashboardRouterProps> = ({
  userRole,
  forcePatientView = false,
}) => {
  const { isPharmacist } = useAuth();
  const { params } = useDashboardParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { view, section, profileTab, ordersTab } = params;
  /** Raw query value — `useDashboardParams` defaults missing section to "dashboard", which broke this effect. */
  const sectionInUrl = searchParams.get("section");
  const viewInUrl = searchParams.get("view");
  const patientBrowseMode = searchParams.get("mode") === "patient";

  useEffect(() => {
    if (!(isPharmacistLikeRole(userRole) || isPharmacist)) return;
    // Browsing marketplace as patient: don't inject pharmacy query params.
    if (
      patientBrowseMode &&
      !(sectionInUrl && PHARMACY_PROFESSIONAL_SECTIONS.has(sectionInUrl))
    ) {
      return;
    }
    if (sectionInUrl == null || sectionInUrl === "") {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("view", "pharmacy");
          next.set("section", "dashboard");
          return next;
        },
        { replace: true },
      );
    } else if (!viewInUrl) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("view", "pharmacy");
          return next;
        },
        { replace: true },
      );
    }
  }, [
    userRole,
    isPharmacist,
    sectionInUrl,
    viewInUrl,
    patientBrowseMode,
    setSearchParams,
  ]);

  if (isPharmacistLikeRole(userRole) || isPharmacist) {
    const wantsProfessionalSurface =
      Boolean(sectionInUrl && PHARMACY_PROFESSIONAL_SECTIONS.has(sectionInUrl));
    if (wantsProfessionalSurface || !forcePatientView) {
      const sectionToUse =
        sectionInUrl && sectionInUrl !== ""
          ? sectionInUrl
          : section || "dashboard";
      return <PharmacyView userRole={userRole} section={sectionToUse} />;
    }
  }
  
  // Doctor / cabinet owner — section-based dashboard (messages, patients, …)
  if (!forcePatientView && isDoctorLikeRole(userRole)) {
    // Only branch on `section` when it is present in the URL. `useDashboardParams`
    // defaults missing section to "dashboard", which would hide `?view=profile` deep links.
    const doctorSectionInUrl =
      sectionInUrl != null && sectionInUrl !== "" ? sectionInUrl : null;
    if (doctorSectionInUrl) {
      switch (doctorSectionInUrl) {
        case "profile":
          return <ProfileView activeTab={profileTab} userRole="doctor" />;
        case "settings":
          return <SettingsView userRole="doctor" />;
        case "prescriptions":
          return <DoctorPrescriptionsView />;
        case "patients":
          return <DoctorPatientView />;
        case "teleconsultations":
          return <DoctorTeleconsultationsView />;
        case "appointments":
          return <DoctorAppointmentsView />;
        case "referral-letters":
          return (
            <div className="container max-w-5xl px-4 py-6">
              <ReferralLetterWebWizard />
            </div>
          );
        case "medical-imaging": {
          const pid = searchParams.get("patientId")?.trim() || undefined;
          return (
            <div className="container max-w-5xl px-4 py-6">
              <MedicalImagingWebPage
                mode="doctor"
                initialPatientId={pid}
              />
            </div>
          );
        }
        case "workplaces":
          return <WorkplacesView />;
        case "notifications":
          return <NotificationsView userRole="doctor" />;
        case "messages":
          return <MessagesWorkspace />;
        case "orders":
          return <OrdersView activeTab={ordersTab || "orders"} userRole="doctor" />;
        case "dashboard":
        default:
          return <HomeView userRole="doctor" />;
      }
    }
    
    // Fallback to view parameter for backward compatibility
    if (view) {
      switch (view) {
        case "profile":
          return <ProfileView activeTab={profileTab} userRole="doctor" />;
        case "settings":
          return <SettingsView userRole="doctor" />;
        case "prescriptions":
          return <DoctorPrescriptionsView />;
        case "teleconsultations":
          return <DoctorTeleconsultationsView />;
        case "notifications":
          return <NotificationsView userRole="doctor" />;
        case "orders":
          return <OrdersView activeTab={ordersTab || "orders"} userRole="doctor" />;
        default:
          return <HomeView userRole="doctor" />;
      }
    }
    
    // Default view if no parameters are provided
    return <HomeView userRole="doctor" />;
  }
  
  // For patients (or any other role), handle based on view parameter
  const patientViewRole = forcePatientView ? "patient" : userRole;
  switch (view) {
    case "profile":
      return <ProfileView activeTab={profileTab} userRole={patientViewRole} />;
    case "settings":
      return <SettingsView userRole={patientViewRole} />;
    case "orders":
      return <OrdersView activeTab={ordersTab} userRole={patientViewRole} />;
    case "prescriptions":
      return (
        <div className="container max-w-5xl px-4 py-6">
          <PatientElectronicPrescriptionsPageInner />
        </div>
      );
    case "uploaded-prescriptions":
      return (
        <div className="container max-w-5xl px-4 py-6">
          <PatientUploadedPrescriptionsView />
        </div>
      );
    case "consultations":
    case "teleconsultations":
      return <TeleconsultationsView userRole={patientViewRole} />;
    case "notifications":
      return <NotificationsView userRole={patientViewRole} />;
    case "medical-imaging":
      return (
        <div className="container max-w-5xl px-4 py-6">
          <MedicalImagingWebPage mode="patient" />
        </div>
      );
    case "referral-letters":
      return (
        <div className="container max-w-5xl px-4 py-6">
          <ReferralLettersPatientList />
        </div>
      );
    case "messages":
      return <MessagesWorkspace />;
    case "payments":
      return <PaymentsDashboardView />;
    case "home":
    default:
      return <HomeView userRole={patientViewRole} />;
  }
};

export default DashboardRouter;
