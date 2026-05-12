import React, { useState, useRef } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Progress } from "../ui/progress";
import { Separator } from "../ui/separator";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Switch } from "../ui/switch";
import {
  Calendar,
  Clock,
  Pill,
  MapPin,
  Bell,
  Heart,
  Activity,
  User,
  Home,
  Menu,
  Search,
  ChevronRight,
  ChevronLeft,
  Plus,
  Video,
  FileText,
  Package,
  AlertCircle,
  CheckCircle2,
  Star,
  Phone,
  Mail,
  Settings,
  LogOut,
  ShieldCheck,
  CreditCard,
  Zap,
  X,
  Upload,
  Camera,
  Edit,
  Trash2,
  Download,
  Share2,
  Lock,
  Globe,
  Users,
  HelpCircle,
  MessageSquare,
  BookOpen,
  Smartphone,
  Moon,
  Sun,
  FileImage,
  ScanLine,
} from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext";
import mediloopLogo from "figma:asset/d42e637aed9b95bedc02c3e1d6cca97f04e824fc.png";
import {
  ProfileHeader,
  CNSCard,
  ProfileMenuGroup,
  RewardCard,
} from "./ProfileComponents";
import { RewardsScreen } from "./RewardsScreen";
import {
  DoctorAppointmentsScreen,
  DoctorPatientsScreen,
  DoctorPrescriptionsListScreen,
  DoctorProfileSettingsScreen,
  DoctorPatientDetailScreen,
  DoctorWritePrescriptionScreen,
  DoctorConsultationNotesScreen,
  DoctorVideoCallScreen,
  DoctorAnalyticsScreen,
  DoctorSignatureScreen,
  PharmacistOrdersScreen,
  PharmacistPrescriptionsScreen,
  PharmacistInventoryScreen,
  PharmacistProfileSettingsScreen,
  PharmacistOrderDetailScreen,
  PharmacistPrepareOrderScreen,
  PharmacistScanQRScreen,
  PharmacistDeliveryScreen,
  PharmacistHistoryScreen,
  PatientSelectGPScreen,
  PatientSelectPharmacyScreen,
  ScreenHeader,
} from "./AllRoleScreens";
import {
  DoctorEditProfileScreen,
  DoctorChangePasswordScreen,
  DoctorCloseAccountScreen,
  PharmacistEditProfileScreen,
  PharmacistChangePasswordScreen,
  PharmacistCloseAccountScreen,
} from "./AdditionalRoleScreens";
import { DoctorReferralLetterScreen } from "./DoctorReferralLetterScreen";
import {
  DoctorAvailabilityEnhancedScreen,
  PatientBookingCalendarScreen,
} from "./CalendarScreens";
import { NotificationBadge, RoleBasedNavigationMenu } from "./NavigationFixes";
import { LoyaltyReferralSection } from "./LoyaltyReferralComponents";
import { MedicalImageryScreen } from "./MedicalImageryScreen";
import { LoyaltyProgramScreen } from "./LoyaltyProgramScreen";
import { ReferralProgramScreen } from "./ReferralProgramScreen";
import { MessagingScreen } from "./MessagingScreen";
import { Toaster } from "sonner@2.0.3";

/**
 * Professional Mobile App Screens for Mediloop - Complete UX Design
 *
 * Beautiful shadows, neumorphic design, comprehensive navigation
 * Inspired by professional UX examples while maintaining Mediloop branding
 */

type ScreenType =
  | "home"
  | "booking"
  | "prescriptions"
  | "delivery"
  | "profile"
  | "all-appointments"
  | "all-prescriptions"
  | "all-orders"
  | "new-prescription"
  | "new-appointment"
  | "medical-history"
  | "allergies"
  | "connected-devices"
  | "notifications-settings"
  | "locations-settings"
  | "privacy-settings"
  | "help-center"
  | "contact-support"
  | "edit-profile"
  | "doctor-profile"
  | "prescription-detail"
  | "order-detail"
  | "doctor-dashboard"
  | "pharmacist-dashboard"
  // Doctor screens
  | "doctor-appointments"
  | "doctor-patients"
  | "doctor-prescriptions"
  | "doctor-profile-settings"
  | "doctor-patient-detail"
  | "doctor-patient-imagery"
  | "doctor-write-prescription"
  | "doctor-consultation-notes"
  | "doctor-video-call"
  | "doctor-availability"
  | "doctor-analytics"
  | "doctor-signature"
  | "doctor-referral-letter"
  | "doctor-edit-profile"
  | "doctor-change-password"
  | "doctor-close-account"
  // Pharmacist screens
  | "pharmacist-orders"
  | "pharmacist-prescriptions"
  | "pharmacist-inventory"
  | "pharmacist-profile-settings"
  | "pharmacist-order-detail"
  | "pharmacist-prepare-order"
  | "pharmacist-scan-qr"
  | "pharmacist-delivery"
  | "pharmacist-history"
  | "pharmacist-edit-profile"
  | "pharmacist-change-password"
  | "pharmacist-close-account"
  // Patient additional screens
  | "patient-select-gp"
  | "patient-select-pharmacy"
  // Messaging screens
  | "messages"
  | "doctor-messages"
  | "pharmacist-messages";

type UserRole = "patient" | "doctor" | "pharmacist";

export function MobileAppScreens() {
  const { t } = useLanguage();
  const [activeScreen, setActiveScreen] = useState<ScreenType>("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>("patient");

  const patientScreens = [
    { id: "home" as ScreenType, name: "Home", icon: Home },
    { id: "booking" as ScreenType, name: "Book", icon: Calendar },
    { id: "prescriptions" as ScreenType, name: "Meds", icon: Pill },
    { id: "delivery" as ScreenType, name: "Orders", icon: Package },
    { id: "profile" as ScreenType, name: "Profile", icon: User },
  ];

  const doctorScreens = [
    { id: "doctor-dashboard" as ScreenType, name: "Dashboard", icon: Home },
    {
      id: "doctor-appointments" as ScreenType,
      name: "Appointments",
      icon: Calendar,
    },
    { id: "doctor-patients" as ScreenType, name: "Patients", icon: Users },
    {
      id: "doctor-prescriptions" as ScreenType,
      name: "Prescriptions",
      icon: Pill,
    },
    {
      id: "doctor-profile-settings" as ScreenType,
      name: "Profile",
      icon: User,
    },
  ];

  const pharmacistScreens = [
    { id: "pharmacist-dashboard" as ScreenType, name: "Dashboard", icon: Home },
    { id: "pharmacist-orders" as ScreenType, name: "Orders", icon: Package },
    { id: "pharmacist-inventory" as ScreenType, name: "Inventory", icon: Pill },
    { id: "pharmacist-scan-qr" as ScreenType, name: "Scan", icon: Camera },
    {
      id: "pharmacist-profile-settings" as ScreenType,
      name: "Profile",
      icon: User,
    },
  ];

  const mainScreens =
    userRole === "doctor"
      ? doctorScreens
      : userRole === "pharmacist"
      ? pharmacistScreens
      : patientScreens;

  const navigateTo = (screen: ScreenType) => {
    setActiveScreen(screen);
    setMenuOpen(false);
  };

  return (
    <>
      <Toaster position="top-center" richColors />
      <div
        className="min-h-screen py-12 px-4"
        style={{
          background: darkMode
            ? "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #334155 100%)"
            : "linear-gradient(135deg, #f0fdfa 0%, #cffafe 50%, #dbeafe 100%)",
        }}
      >
        <div className="max-w-7xl mx-auto">
          {/* Header with Logo - DRAMATIC GLOW */}
          <div className="text-center mb-12 relative">
            {/* Dark Mode Toggle */}
            <button
              onClick={() => {
                console.log("Toggle clicked, current darkMode:", darkMode);
                setDarkMode(!darkMode);
              }}
              className="absolute top-0 right-0 p-3 rounded-2xl transition-all hover:scale-110 z-50"
              style={{
                background: darkMode
                  ? "rgba(255, 255, 255, 0.1)"
                  : "rgba(20, 184, 166, 0.1)",
                boxShadow: darkMode
                  ? "0 8px 24px rgba(20, 184, 166, 0.3)"
                  : "0 8px 24px rgba(20, 184, 166, 0.2)",
                cursor: "pointer",
              }}
            >
              {darkMode ? (
                <Sun
                  className="w-6 h-6"
                  style={{ color: "rgb(251, 191, 36)" }}
                />
              ) : (
                <Moon
                  className="w-6 h-6"
                  style={{ color: "rgb(20, 184, 166)" }}
                />
              )}
            </button>

            <div
              className="flex justify-center mb-6"
              style={{
                filter: "drop-shadow(0 20px 40px rgba(20, 184, 166, 0.6))",
                animation: "pulse 3s ease-in-out infinite",
              }}
            >
              <img src={mediloopLogo} alt="Mediloop" className="h-20 w-auto" />
            </div>
            <h1
              className="mb-4 text-4xl"
              style={{
                background:
                  "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                textShadow: "0 0 30px rgba(20, 184, 166, 0.3)",
              }}
            >
              Mediloop Mobile App
            </h1>
            {/* <p className="text-lg" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
            ✨ Professional UX Design • 20+ Screens • Beautiful Shadows ✨
          </p> */}
          </div>
          {/* Role Selector */}
          <div className="flex justify-center gap-4 mb-8">
            {(["patient", "doctor", "pharmacist"] as UserRole[]).map((role) => (
              <button
                key={role}
                onClick={() => {
                  setUserRole(role);
                  if (role === "doctor") setActiveScreen("doctor-dashboard");
                  else if (role === "pharmacist")
                    setActiveScreen("pharmacist-dashboard");
                  else setActiveScreen("home");
                }}
                className="px-6 py-3 rounded-xl font-semibold transition-all duration-300 capitalize"
                style={
                  userRole === role
                    ? {
                        background:
                          "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
                        color: "white",
                        boxShadow: "0 10px 30px rgba(20, 184, 166, 0.4)",
                        transform: "scale(1.05)",
                      }
                    : {
                        background: darkMode
                          ? "rgba(255, 255, 255, 0.1)"
                          : "white",
                        color: darkMode ? "white" : "rgb(75, 85, 99)",
                        boxShadow: "0 4px 12px rgba(0, 0, 0, 0.1)",
                      }
                }
              >
                {role}
              </button>
            ))}
          </div>
          {/* Screen Selector - DRAMATIC BUTTONS
          <div className="flex justify-center gap-4 mb-12 flex-wrap">
            {mainScreens.map((screen) => (
              <Button
                key={screen.id}
                variant={activeScreen === screen.id ? "default" : "outline"}
                onClick={() => navigateTo(screen.id)}
                className="gap-2 px-6 py-6 text-base transition-all duration-300"
                style={
                  activeScreen === screen.id
                    ? {
                        background:
                          "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
                        color: "white",
                        borderColor: "transparent",
                        boxShadow:
                          "0 20px 60px rgba(20, 184, 166, 0.6), 0 0 30px rgba(6, 182, 212, 0.4)",
                        transform: "scale(1.15) translateY(-4px)",
                      }
                    : {
                        boxShadow: "0 10px 30px rgba(0, 0, 0, 0.15)",
                        transform: "scale(1)",
                      }
                }
              >
                <screen.icon className="w-5 h-5" />
                {screen.name}
              </Button>
            ))}
          </div> */}
          {/* Mobile Screen Container */}
          <div className="flex justify-center">
            <div className="relative">
              {/* Phone Frame with MASSIVE DRAMATIC SHADOW */}
              <div
                className="w-[375px] h-[812px] rounded-[3rem] border-[16px] border-gray-900 overflow-hidden relative transition-all duration-700 hover:scale-105"
                style={{
                  background:
                    "linear-gradient(135deg, #ffffff 0%, #f9fafb 50%, #ffffff 100%)",
                  boxShadow: `
                  0 60px 120px -20px rgba(0, 0, 0, 0.5),
                  0 40px 80px -30px rgba(20, 184, 166, 0.6),
                  0 20px 40px -10px rgba(6, 182, 212, 0.4),
                  0 0 60px rgba(20, 184, 166, 0.3),
                  inset 0 2px 4px rgba(255, 255, 255, 0.5)
                `,
                }}
              >
                {/* Notch */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-7 bg-gray-900 rounded-b-3xl z-50"></div>

                {/* Screen Content */}
                <div
                  className="h-full overflow-y-auto"
                  style={{
                    background: darkMode
                      ? "linear-gradient(to bottom, #1a1d2e, #252836)"
                      : "linear-gradient(to bottom, rgb(249, 250, 251), white)",
                  }}
                >
                  {activeScreen === "home" && (
                    <HomeScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      onMenuOpen={() => setMenuOpen(true)}
                      onNotificationsOpen={() => setNotificationsOpen(true)}
                    />
                  )}
                  {activeScreen === "doctor-dashboard" && (
                    <DoctorDashboard
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      onMenuOpen={() => setMenuOpen(true)}
                      onNotificationsOpen={() => setNotificationsOpen(true)}
                    />
                  )}
                  {activeScreen === "pharmacist-dashboard" && (
                    <PharmacistDashboard
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      onMenuOpen={() => setMenuOpen(true)}
                      onNotificationsOpen={() => setNotificationsOpen(true)}
                    />
                  )}
                  {activeScreen === "booking" && (
                    <BookingScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "prescriptions" && (
                    <PrescriptionsScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "delivery" && (
                    <DeliveryScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "profile" && (
                    <ProfileScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "all-appointments" && (
                    <AllAppointmentsScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "all-prescriptions" && (
                    <AllPrescriptionsScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "all-orders" && (
                    <AllOrdersScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "new-prescription" && (
                    <NewPrescriptionScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "new-appointment" && (
                    <NewAppointmentScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "medical-history" && (
                    <MedicalHistoryScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "allergies" && (
                    <AllergiesScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "medical-imagery" && (
                    <MedicalImageryScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      userRole="patient"
                    />
                  )}
                  {activeScreen === "connected-devices" && (
                    <ConnectedDevicesScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "notifications-settings" && (
                    <NotificationsSettingsScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "locations-settings" && (
                    <LocationsSettingsScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "privacy-settings" && (
                    <PrivacySettingsScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "rewards" && (
                    <RewardsScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      userRole={userRole}
                      userName={
                        userRole === "doctor"
                          ? "Emily Watson"
                          : userRole === "pharmacist"
                          ? "Alex Martinez"
                          : "Sarah Anderson"
                      }
                    />
                  )}
                  {activeScreen === "loyalty-program" && (
                    <LoyaltyProgramScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      userRole={userRole}
                    />
                  )}
                  {activeScreen === "referral-program" && (
                    <ReferralProgramScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      userRole={userRole}
                      userName={
                        userRole === "doctor"
                          ? "Emily Watson"
                          : userRole === "pharmacist"
                          ? "Alex Martinez"
                          : "Sarah Anderson"
                      }
                    />
                  )}
                  {activeScreen === "help-center" && (
                    <HelpCenterScreen
                      onNavigate={navigateTo}
                      userRole={userRole}
                    />
                  )}
                  {activeScreen === "contact-support" && (
                    <ContactSupportScreen
                      onNavigate={navigateTo}
                      userRole={userRole}
                    />
                  )}
                  {activeScreen === "edit-profile" && (
                    <EditProfileScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "doctor-profile" && (
                    <DoctorProfileScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "prescription-detail" && (
                    <PrescriptionDetailScreen onNavigate={navigateTo} />
                  )}
                  {activeScreen === "order-detail" && (
                    <OrderDetailScreen onNavigate={navigateTo} />
                  )}

                  {/* Doctor Screens */}
                  {activeScreen === "doctor-appointments" && (
                    <DoctorAppointmentsScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-patients" && (
                    <DoctorPatientsScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-prescriptions" && (
                    <DoctorPrescriptionsListScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-profile-settings" && (
                    <DoctorProfileSettingsScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-patient-detail" && (
                    <DoctorPatientDetailScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-patient-imagery" && (
                    <MedicalImageryScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      userRole="doctor"
                    />
                  )}
                  {activeScreen === "doctor-write-prescription" && (
                    <DoctorWritePrescriptionScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-consultation-notes" && (
                    <DoctorConsultationNotesScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-video-call" && (
                    <DoctorVideoCallScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-availability" && (
                    <DoctorAvailabilityEnhancedScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-analytics" && (
                    <DoctorAnalyticsScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-signature" && (
                    <DoctorSignatureScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-referral-letter" && (
                    <DoctorReferralLetterScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-edit-profile" && (
                    <DoctorEditProfileScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-change-password" && (
                    <DoctorChangePasswordScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "doctor-close-account" && (
                    <DoctorCloseAccountScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}

                  {/* Pharmacist Screens */}
                  {activeScreen === "pharmacist-orders" && (
                    <PharmacistOrdersScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-prescriptions" && (
                    <PharmacistPrescriptionsScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-inventory" && (
                    <PharmacistInventoryScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-profile-settings" && (
                    <PharmacistProfileSettingsScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-order-detail" && (
                    <PharmacistOrderDetailScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-prepare-order" && (
                    <PharmacistPrepareOrderScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-scan-qr" && (
                    <PharmacistScanQRScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-delivery" && (
                    <PharmacistDeliveryScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-history" && (
                    <PharmacistHistoryScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-edit-profile" && (
                    <PharmacistEditProfileScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-change-password" && (
                    <PharmacistChangePasswordScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "pharmacist-close-account" && (
                    <PharmacistCloseAccountScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}

                  {/* Patient Additional Screens */}
                  {activeScreen === "patient-select-gp" && (
                    <PatientSelectGPScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}
                  {activeScreen === "patient-select-pharmacy" && (
                    <PatientSelectPharmacyScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                    />
                  )}

                  {/* Messaging Screens */}
                  {activeScreen === "messages" && (
                    <MessagingScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      userRole="patient"
                    />
                  )}
                  {activeScreen === "doctor-messages" && (
                    <MessagingScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      userRole="doctor"
                    />
                  )}
                  {activeScreen === "pharmacist-messages" && (
                    <MessagingScreen
                      darkMode={darkMode}
                      onNavigate={navigateTo}
                      userRole="pharmacist"
                    />
                  )}
                </div>

                {/* Navigation Menu Overlay */}
                {menuOpen && (
                  <div
                    className="absolute inset-0 z-40"
                    style={{
                      animation: "fadeIn 0.3s ease-out",
                    }}
                  >
                    <style>{`
                    @keyframes fadeIn {
                      from { opacity: 0; }
                      to { opacity: 1; }
                    }
                    @keyframes slideInLeft {
                      from { transform: translateX(-100%); }
                      to { transform: translateX(0); }
                    }
                  `}</style>
                    <div
                      className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
                      onClick={() => setMenuOpen(false)}
                    />
                    <div
                      className="absolute top-0 left-0 bottom-0 w-[280px] bg-white shadow-2xl"
                      style={{
                        boxShadow: "10px 0 30px rgba(0, 0, 0, 0.3)",
                        animation:
                          "slideInLeft 0.4s cubic-bezier(0.4, 0, 0.2, 1)",
                      }}
                    >
                      <RoleBasedNavigationMenu
                        userRole={userRole}
                        onNavigate={navigateTo}
                        onClose={() => setMenuOpen(false)}
                      />
                    </div>
                  </div>
                )}

                {/* Notifications Popup */}
                {notificationsOpen && (
                  <div
                    className="absolute inset-0 z-40"
                    style={{
                      animation: "fadeIn 0.3s ease-out",
                    }}
                  >
                    <div
                      className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                      onClick={() => setNotificationsOpen(false)}
                    />
                    <div
                      className="absolute top-16 left-4 right-4 bg-white rounded-3xl overflow-hidden"
                      style={{
                        boxShadow: "0 30px 60px rgba(0, 0, 0, 0.3)",
                        animation:
                          "slideDown 0.4s cubic-bezier(0.4, 0, 0.2, 1)",
                        maxHeight: "500px",
                      }}
                    >
                      <style>{`
                      @keyframes slideDown {
                        from { transform: translateY(-20px); opacity: 0; }
                        to { transform: translateY(0); opacity: 1; }
                      }
                    `}</style>

                      {/* Notifications Header */}
                      <div
                        className="p-5"
                        style={{
                          background:
                            "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-white text-xl font-semibold">
                            Notifications
                          </h3>
                          <button
                            onClick={() => setNotificationsOpen(false)}
                            className="p-2 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
                          >
                            <X className="w-5 h-5 text-white" />
                          </button>
                        </div>
                      </div>

                      {/* Notifications List */}
                      <div className="max-h-[400px] overflow-y-auto">
                        {[
                          {
                            icon: Calendar,
                            title: "Upcoming Appointment",
                            message:
                              "Video call with Dr. Chen tomorrow at 10:30 AM",
                            time: "2h ago",
                            color: "rgb(20, 184, 166)",
                            unread: true,
                          },
                          {
                            icon: Pill,
                            title: "Medication Reminder",
                            message: "Time to take your Amoxicillin (500mg)",
                            time: "4h ago",
                            color: "rgb(59, 130, 246)",
                            unread: true,
                          },
                          {
                            icon: Package,
                            title: "Order Delivered",
                            message:
                              "Your prescription order #ML-2847 has been delivered",
                            time: "1d ago",
                            color: "rgb(34, 197, 94)",
                            unread: false,
                          },
                          {
                            icon: Heart,
                            title: "Health Milestone",
                            message:
                              "Great job! You reached 10,000 steps today",
                            time: "2d ago",
                            color: "rgb(239, 68, 68)",
                            unread: false,
                          },
                        ].map((notification, i) => (
                          <div key={i}>
                            <button
                              className="w-full p-4 hover:bg-gray-50 transition-colors text-left"
                              onClick={() => setNotificationsOpen(false)}
                            >
                              <div className="flex gap-3">
                                <div
                                  className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
                                  style={{
                                    backgroundColor: `${notification.color}20`,
                                  }}
                                >
                                  <notification.icon
                                    className="w-6 h-6"
                                    style={{ color: notification.color }}
                                  />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between mb-1">
                                    <p className="text-sm font-semibold">
                                      {notification.title}
                                    </p>
                                    {notification.unread && (
                                      <span className="w-2 h-2 bg-red-500 rounded-full flex-shrink-0 mt-1.5 ml-2"></span>
                                    )}
                                  </div>
                                  <p className="text-xs text-muted-foreground mb-1">
                                    {notification.message}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {notification.time}
                                  </p>
                                </div>
                              </div>
                            </button>
                            {i < 3 && <Separator />}
                          </div>
                        ))}
                      </div>

                      {/* View All Button */}
                      <div className="p-4 border-t">
                        <Button
                          variant="outline"
                          className="w-full rounded-xl"
                          onClick={() => setNotificationsOpen(false)}
                        >
                          View All Notifications
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bottom Navigation - ICONS ONLY WITH HUGE SHADOWS */}
                <div
                  className="absolute bottom-0 left-0 right-0 backdrop-blur-2xl px-4 py-4 pb-7"
                  style={{
                    background: darkMode
                      ? "rgba(15, 23, 42, 0.95)"
                      : "rgba(255, 255, 255, 0.9)",
                    borderTop: darkMode
                      ? "1px solid rgba(255, 255, 255, 0.1)"
                      : "1px solid rgba(229, 231, 235, 0.5)",
                    boxShadow: darkMode
                      ? "0 -10px 40px rgba(0, 0, 0, 0.5)"
                      : "0 -10px 40px rgba(0, 0, 0, 0.1)",
                  }}
                >
                  <div className="flex justify-around items-center">
                    {mainScreens.map((screen) => {
                      const Icon = screen.icon;
                      const isActive = activeScreen === screen.id;
                      return (
                        <button
                          key={screen.id}
                          onClick={() => navigateTo(screen.id)}
                          className="relative flex items-center justify-center transition-all duration-500"
                          title={screen.name}
                        >
                          <div
                            className={`p-4 rounded-3xl transition-all duration-500 ${
                              isActive
                                ? "scale-125"
                                : "scale-100 hover:scale-110"
                            }`}
                            style={
                              isActive
                                ? {
                                    background:
                                      "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
                                    boxShadow:
                                      "0 8px 20px rgba(20, 184, 166, 0.4), 0 3px 10px rgba(6, 182, 212, 0.3)",
                                    transform: "translateY(-8px)",
                                  }
                                : {
                                    background: "transparent",
                                    transform: "translateY(0)",
                                  }
                            }
                          >
                            <Icon
                              className="w-6 h-6"
                              style={
                                isActive
                                  ? {
                                      color: "white",
                                      filter:
                                        "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2))",
                                    }
                                  : {
                                      color: darkMode
                                        ? "rgb(148, 163, 184)"
                                        : "rgb(107, 114, 128)",
                                    }
                              }
                            />
                          </div>
                          {isActive && (
                            <div
                              className="absolute -bottom-3 w-2 h-2 rounded-full"
                              style={{
                                background:
                                  "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
                                boxShadow: "0 4px 12px rgba(20, 184, 166, 0.8)",
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Screen Label */}
              <div className="text-center mt-4">
                <p className="text-sm text-muted-foreground">
                  {getScreenTitle(activeScreen)}
                </p>
              </div>
            </div>
          </div>
          {/* Instructions */}
          <div className="mt-12 max-w-2xl mx-auto">
            <Card
              className="shadow-2xl border-0"
              style={{
                boxShadow:
                  "0 20px 40px rgba(0, 0, 0, 0.1), 0 0 20px rgba(20, 184, 166, 0.05)",
              }}
            >
              {/* <CardHeader>
                <CardTitle>✨ Professional UX Design</CardTitle>
                <CardDescription>
                  Complete mobile app with 20+ screens, beautiful shadows, and
                  polished interactions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-gradient-to-br from-teal-50 to-cyan-50 rounded-xl">
                    <p className="text-sm">
                      <strong>Beautiful Shadows</strong>
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Soft, layered depth effects
                    </p>
                  </div>
                  <div className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl">
                    <p className="text-sm">
                      <strong>Icon Navigation</strong>
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Clean, label-free bottom nav
                    </p>
                  </div>
                  <div className="p-4 bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl">
                    <p className="text-sm">
                      <strong>20+ Screens</strong>
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Complete user journeys
                    </p>
                  </div>
                  <div className="p-4 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl">
                    <p className="text-sm">
                      <strong>Brand Consistent</strong>
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Mediloop teal-cyan colors
                    </p>
                  </div>
                </div>
              </CardContent> */}
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}

// Helper function to get screen titles
function getScreenTitle(screen: ScreenType): string {
  const titles: Record<ScreenType, string> = {
    home: "Home Dashboard",
    booking: "Book Appointment",
    prescriptions: "My Prescriptions",
    delivery: "Medication Delivery",
    profile: "My Profile",
    "all-appointments": "All Appointments",
    "all-prescriptions": "All Prescriptions",
    "all-orders": "All Orders",
    "new-prescription": "New Prescription",
    "new-appointment": "Book New Appointment",
    "medical-history": "Medical History",
    allergies: "Allergies & Reactions",
    "medical-imagery": "Medical Imagery",
    "connected-devices": "Connected Devices",
    "notifications-settings": "Notifications",
    "locations-settings": "Locations",
    "privacy-settings": "Privacy & Security",
    "help-center": "Help Center",
    "contact-support": "Contact Support",
    "loyalty-program": "Loyalty Program",
    "referral-program": "Referral Program",
    "edit-profile": "Edit Profile",
    "doctor-profile": "Doctor Profile",
    "prescription-detail": "Prescription Details",
    "order-detail": "Order Details",
  };
  return titles[screen] || screen;
}

// Navigation Menu Component - NOW USING RoleBasedNavigationMenu from NavigationFixes.tsx

// Screen Components with beautiful shadows and spacing
function HomeScreen({
  darkMode,
  onNavigate,
  onMenuOpen,
  onNotificationsOpen,
}: {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
  onMenuOpen: () => void;
  onNotificationsOpen: () => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <img src={mediloopLogo} alt="Mediloop" className="h-8 w-auto" />
          <span
            className="text-lg font-semibold"
            style={{
              color: darkMode ? "white" : "black",
            }}
          >
            Mediloop
          </span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onNotificationsOpen}
            className="relative p-2.5 rounded-full transition-all hover:scale-105"
            style={{
              background: darkMode ? "rgba(255, 255, 255, 0.1)" : "white",
              boxShadow: darkMode
                ? "0 4px 12px rgba(20, 184, 166, 0.2)"
                : "0 4px 12px rgba(0, 0, 0, 0.08)",
            }}
          >
            <Bell
              className="w-5 h-5"
              style={{ color: darkMode ? "white" : "rgb(75, 85, 99)" }}
            />
            <NotificationBadge count={3} darkMode={darkMode} />
          </button>
          <button
            onClick={onMenuOpen}
            className="p-2.5 rounded-full transition-all hover:scale-105"
            style={{
              background: darkMode ? "rgba(255, 255, 255, 0.1)" : "white",
              boxShadow: darkMode
                ? "0 4px 12px rgba(20, 184, 166, 0.2)"
                : "0 4px 12px rgba(0, 0, 0, 0.08)",
            }}
          >
            <Menu
              className="w-5 h-5"
              style={{ color: darkMode ? "white" : "rgb(75, 85, 99)" }}
            />
          </button>
        </div>
      </div>

      {/* Greeting */}
      <div className="mb-6">
        <p
          className="text-sm"
          style={{
            color: darkMode ? "rgb(148, 163, 184)" : "rgb(107, 114, 128)",
          }}
        >
          Good morning
        </p>
        <h2
          className="text-2xl mt-1"
          style={{ color: darkMode ? "white" : "inherit" }}
        >
          Sarah Anderson
        </h2>
      </div>

      {/* Quick Actions Card - BEAUTIFUL SHADOW */}
      <div
        className="mb-8 p-8 rounded-[2rem] overflow-hidden transition-all duration-500 hover:scale-105"
        style={{
          background:
            "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
          boxShadow: `
            0 20px 40px rgba(20, 184, 166, 0.35),
            0 10px 20px rgba(6, 182, 212, 0.25),
            0 0 25px rgba(20, 184, 166, 0.15),
            inset 0 1px 2px rgba(255, 255, 255, 0.3)
          `,
        }}
      >
        <h3
          className="text-white mb-6 text-xl font-semibold"
          style={{
            textShadow: "0 2px 10px rgba(0, 0, 0, 0.2)",
          }}
        >
          Quick Actions
        </h3>
        <div className="grid grid-cols-2 gap-4">
          {[
            { icon: Video, label: "Video Call", action: "booking" },
            { icon: Calendar, label: "Book GP", action: "booking" },
            { icon: MessageSquare, label: "Messages", action: "messages" },
            { icon: Package, label: "Track Order", action: "delivery" },
          ].map((action) => (
            <button
              key={action.label}
              onClick={() => onNavigate(action.action as ScreenType)}
              className="p-5 rounded-3xl backdrop-blur-md text-white border-2 border-white/30 transition-all duration-300 hover:scale-110 hover:-translate-y-2 flex flex-col items-center gap-3"
              style={{
                background: "rgba(255, 255, 255, 0.15)",
                boxShadow:
                  "0 10px 30px rgba(0, 0, 0, 0.2), inset 0 1px 2px rgba(255, 255, 255, 0.3)",
              }}
            >
              <action.icon
                className="w-9 h-9"
                style={{
                  filter: "drop-shadow(0 4px 8px rgba(0, 0, 0, 0.2))",
                }}
              />
              <span className="text-sm font-semibold">{action.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Upcoming Appointment - HUGE DRAMATIC SHADOW */}
      <div className="mb-8">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-2xl font-semibold">Upcoming</h3>
          <button
            onClick={() => onNavigate("all-appointments")}
            className="text-base px-5 py-2 rounded-2xl font-semibold transition-all duration-300 hover:scale-110"
            style={{
              color: "rgb(20, 184, 166)",
              background: "rgba(20, 184, 166, 0.1)",
              boxShadow: "0 4px 15px rgba(20, 184, 166, 0.2)",
            }}
          >
            View All →
          </button>
        </div>
        <div
          className="bg-white p-6 rounded-[2rem] transition-all duration-500 hover:scale-105 hover:-translate-y-2"
          style={{
            boxShadow: `
              0 30px 60px rgba(0, 0, 0, 0.15),
              0 15px 30px rgba(0, 0, 0, 0.1),
              0 5px 15px rgba(0, 0, 0, 0.08),
              0 0 40px rgba(20, 184, 166, 0.1)
            `,
          }}
        >
          <div className="flex gap-4 mb-4">
            <Avatar className="h-16 w-16 ring-4 ring-teal-50">
              <AvatarImage src="https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=100&h=100&fit=crop" />
              <AvatarFallback>MC</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <p className="text-sm font-medium">Dr. Michael Chen</p>
                  <p className="text-xs text-muted-foreground">
                    General Practitioner
                  </p>
                </div>
                <Badge
                  className="bg-emerald-100 text-emerald-700 border-0"
                  style={{
                    boxShadow: "0 2px 8px rgba(16, 185, 129, 0.2)",
                  }}
                >
                  Video
                </Badge>
              </div>
              <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4" />
                  <span>Dec 29, 2024</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  <span>10:30 AM</span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <Button
              className="flex-1 text-sm rounded-xl"
              style={{
                background:
                  "linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))",
                boxShadow: "0 6px 16px rgba(20, 184, 166, 0.3)",
              }}
            >
              Join Call
            </Button>
            <Button
              variant="outline"
              className="text-sm rounded-xl"
              style={{
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)",
              }}
            >
              Reschedule
            </Button>
          </div>
        </div>
      </div>

      {/* Recent Prescriptions */}
      <div className="mb-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg">Recent Prescriptions</h3>
          <button
            onClick={() => onNavigate("all-prescriptions")}
            className="text-sm px-4 py-1.5 rounded-full"
            style={{ color: "rgb(20, 184, 166)" }}
          >
            View All
          </button>
        </div>
        <div className="space-y-3">
          {[
            {
              name: "Amoxicillin 500mg",
              info: "3x daily • 7 days left",
              color: "bg-emerald-100",
              iconColor: "text-teal-600",
            },
            {
              name: "Lisinopril 10mg",
              info: "1x daily • Chronic",
              color: "bg-blue-100",
              iconColor: "text-blue-600",
            },
          ].map((med) => (
            <button
              key={med.name}
              onClick={() => onNavigate("prescription-detail")}
              className="w-full bg-white p-4 rounded-2xl flex items-center gap-3 transition-all hover:scale-[1.02]"
              style={{
                boxShadow: "0 8px 16px rgba(0, 0, 0, 0.06)",
              }}
            >
              <div
                className={`w-12 h-12 rounded-xl ${med.color} flex items-center justify-center`}
              >
                <Pill className={`w-6 h-6 ${med.iconColor}`} />
              </div>
              <div className="flex-1 text-left">
                <p className="text-sm font-medium">{med.name}</p>
                <p className="text-xs text-muted-foreground">{med.info}</p>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
          ))}
        </div>
      </div>

      {/* Health Stats */}
      <div>
        <h3 className="text-lg mb-4">Health Overview</h3>
        <div className="grid grid-cols-2 gap-4">
          {[
            {
              icon: Heart,
              label: "Heart Rate",
              value: "72",
              unit: "bpm",
              color: "text-red-500",
              bg: "bg-red-50",
            },
            {
              icon: Activity,
              label: "Steps Today",
              value: "8,432",
              unit: "",
              color: "text-teal-600",
              bg: "bg-teal-50",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-white p-5 rounded-2xl transition-all hover:scale-[1.02]"
              style={{
                boxShadow: "0 8px 16px rgba(0, 0, 0, 0.06)",
              }}
            >
              <div
                className={`w-10 h-10 rounded-xl ${stat.bg} flex items-center justify-center mb-3`}
              >
                <stat.icon className={`w-5 h-5 ${stat.color}`} />
              </div>
              <p className="text-xs text-muted-foreground mb-1">{stat.label}</p>
              <p className="text-2xl font-semibold">
                {stat.value}{" "}
                <span className="text-sm text-muted-foreground font-normal">
                  {stat.unit}
                </span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Continue with other screens in next message due to length...
// I'll create a comprehensive set including BookingScreen, PrescriptionsScreen, DeliveryScreen, ProfileScreen,
// and all the detail/create screens you requested

function BookingScreen({
  darkMode,
  onNavigate,
}: {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        darkMode={darkMode}
        title="Book Appointment"
        onBack={() => onNavigate("home")}
      />

      {/* Search */}
      <div className="mb-6">
        <div
          className="relative bg-white rounded-2xl"
          style={{
            boxShadow: "0 8px 16px rgba(0, 0, 0, 0.06)",
          }}
        >
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search doctors, specialties..."
            className="w-full pl-12 pr-4 py-4 bg-transparent rounded-2xl text-sm focus:outline-none"
          />
        </div>
      </div>

      {/* Specialties */}
      <div className="mb-6">
        <h3 className="text-lg mb-4">Specialties</h3>
        <div className="grid grid-cols-4 gap-3">
          {[
            {
              name: "General",
              icon: Heart,
              color: "rgb(20, 184, 166)",
              bg: "rgba(20, 184, 166, 0.1)",
            },
            {
              name: "Cardio",
              icon: Heart,
              color: "rgb(239, 68, 68)",
              bg: "rgba(239, 68, 68, 0.1)",
            },
            {
              name: "Dental",
              icon: Activity,
              color: "rgb(59, 130, 246)",
              bg: "rgba(59, 130, 246, 0.1)",
            },
            {
              name: "Pediatric",
              icon: User,
              color: "rgb(168, 85, 247)",
              bg: "rgba(168, 85, 247, 0.1)",
            },
          ].map((spec) => (
            <button
              key={spec.name}
              className="bg-white p-4 rounded-2xl flex flex-col items-center gap-2 transition-all hover:scale-105"
              style={{
                boxShadow: "0 6px 12px rgba(0, 0, 0, 0.05)",
              }}
            >
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: spec.bg }}
              >
                <spec.icon className="w-6 h-6" style={{ color: spec.color }} />
              </div>
              <span className="text-xs text-center">{spec.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Available Doctors */}
      <div>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg">Available Today</h3>
          <button className="text-sm text-teal-600">Filter</button>
        </div>
        <div className="space-y-3">
          {[
            {
              name: "Dr. Emily Watson",
              specialty: "General Practitioner",
              rating: 4.9,
              time: "2:00 PM",
              distance: "1.2 km",
            },
            {
              name: "Dr. James Rodriguez",
              specialty: "Cardiologist",
              rating: 4.8,
              time: "3:30 PM",
              distance: "2.1 km",
            },
          ].map((doctor) => (
            <button
              key={doctor.name}
              onClick={() => onNavigate("doctor-profile")}
              className="w-full bg-white p-5 rounded-3xl transition-all hover:scale-[1.02]"
              style={{
                boxShadow: "0 12px 24px rgba(0, 0, 0, 0.08)",
              }}
            >
              <div className="flex gap-4 mb-4">
                <Avatar className="h-16 w-16 rounded-2xl ring-4 ring-teal-50">
                  <AvatarImage
                    src={`https://images.unsplash.com/photo-${
                      doctor.rating > 4.85
                        ? "1594824476967-48c8b964273f"
                        : "1612349317150-e413f6a5b16d"
                    }?w=100&h=100&fit=crop`}
                  />
                  <AvatarFallback>
                    {doctor.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 text-left">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="text-sm font-medium">{doctor.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {doctor.specialty}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 px-2 py-1 bg-yellow-50 rounded-lg">
                      <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
                      <span className="text-xs font-medium">
                        {doctor.rating}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{doctor.time}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{doctor.distance}</span>
                    </div>
                  </div>
                </div>
              </div>
              <Button
                className="w-full rounded-xl"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate("new-appointment");
                }}
                style={{
                  background:
                    "linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))",
                  boxShadow: "0 6px 16px rgba(20, 184, 166, 0.3)",
                }}
              >
                Book Now
              </Button>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ScreenHeader is now imported from AllRoleScreens

// Due to length, I'll continue with the remaining screens in the next file segment
// For now, let me create placeholder screens that we'll enhance

function PrescriptionsScreen({
  darkMode,
  onNavigate,
}: {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        darkMode={darkMode}
        title="Prescriptions"
        onBack={() => onNavigate("home")}
        action={
          <button
            onClick={() => onNavigate("new-prescription")}
            className="p-2.5 rounded-full bg-white transition-all hover:scale-105"
            style={{
              background:
                "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
              boxShadow: "0 6px 16px rgba(20, 184, 166, 0.3)",
            }}
          >
            <Plus className="w-5 h-5 text-white" />
          </button>
        }
      />

      {/* Active Medications */}
      <div className="mb-6">
        <h3
          className="text-lg mb-4"
          style={{ color: darkMode ? "white" : "inherit" }}
        >
          Active Medications
        </h3>
        <div className="space-y-4">
          {[
            {
              name: "Amoxicillin",
              dosage: "500mg",
              frequency: "3x daily",
              remaining: 7,
              total: 10,
              type: "Antibiotic",
              color: "rgb(20, 184, 166)",
            },
            {
              name: "Lisinopril",
              dosage: "10mg",
              frequency: "1x daily",
              remaining: 28,
              total: 30,
              type: "Blood Pressure",
              color: "rgb(59, 130, 246)",
            },
          ].map((med) => (
            <button
              key={med.name}
              onClick={() => onNavigate("prescription-detail")}
              className="w-full p-5 rounded-3xl transition-all hover:scale-[1.02]"
              style={{
                background: darkMode ? "rgba(255, 255, 255, 0.05)" : "white",
                backdropFilter: darkMode ? "blur(20px)" : "none",
                boxShadow: darkMode
                  ? "0 12px 24px rgba(0, 0, 0, 0.3)"
                  : "0 12px 24px rgba(0, 0, 0, 0.08)",
                border: darkMode
                  ? "1px solid rgba(255, 255, 255, 0.1)"
                  : "none",
              }}
            >
              <div className="flex gap-4 mb-4">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: `${med.color}20`,
                    boxShadow: `0 4px 12px ${med.color}30`,
                  }}
                >
                  <Pill className="w-8 h-8" style={{ color: med.color }} />
                </div>
                <div className="flex-1 text-left">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p
                        className="text-sm font-medium"
                        style={{ color: darkMode ? "white" : "inherit" }}
                      >
                        {med.name} {med.dosage}
                      </p>
                      <p
                        className="text-xs"
                        style={{
                          color: darkMode
                            ? "rgb(148, 163, 184)"
                            : "rgb(107, 114, 128)",
                        }}
                      >
                        {med.frequency}
                      </p>
                    </div>
                    <Badge
                      className="text-xs border-0"
                      style={{
                        background: darkMode
                          ? "rgba(255, 255, 255, 0.1)"
                          : "rgb(243, 244, 246)",
                        color: darkMode
                          ? "rgb(148, 163, 184)"
                          : "rgb(55, 65, 81)",
                      }}
                    >
                      {med.type}
                    </Badge>
                  </div>
                </div>
              </div>
              <div className="mb-3">
                <div className="flex justify-between items-center mb-2">
                  <span
                    className="text-xs"
                    style={{
                      color: darkMode
                        ? "rgb(148, 163, 184)"
                        : "rgb(107, 114, 128)",
                    }}
                  >
                    {med.remaining} days remaining
                  </span>
                  <span
                    className="text-xs font-medium"
                    style={{ color: med.color }}
                  >
                    {Math.round((med.remaining / med.total) * 100)}%
                  </span>
                </div>
                <div style={{ position: "relative" }}>
                  <style>{`
                    [data-slot="progress-indicator"] {
                      background: linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212)) !important;
                    }
                  `}</style>
                  <Progress
                    value={(med.remaining / med.total) * 100}
                    className="h-2"
                    style={{
                      boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)",
                      background: darkMode
                        ? "rgba(255, 255, 255, 0.1)"
                        : "rgba(20, 184, 166, 0.2)",
                    }}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  className="flex-1 rounded-xl text-sm py-2 px-4 transition-all hover:scale-105"
                  style={{
                    background: `linear-gradient(to right, ${med.color}, ${med.color}dd)`,
                    boxShadow: `0 4px 12px ${med.color}40`,
                    color: "white",
                    border: "none",
                    fontWeight: "500",
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  Refill
                </button>
                <Button
                  variant="outline"
                  className="rounded-xl text-sm"
                  style={{
                    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)",
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  Details
                </Button>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* View All Link */}
      <button
        onClick={() => onNavigate("all-prescriptions")}
        className="w-full py-3 text-sm text-teal-600 font-medium"
      >
        View All Prescriptions →
      </button>
    </div>
  );
}

function DeliveryScreen({
  darkMode,
  onNavigate,
}: {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        darkMode={darkMode}
        title="Delivery"
        onBack={() => onNavigate("home")}
      />

      {/* Active Delivery Card */}
      <div
        className="mb-6 p-6 rounded-3xl overflow-hidden transition-all hover:scale-[1.02]"
        style={{
          background:
            "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
          boxShadow: "0 20px 40px rgba(20, 184, 166, 0.3)",
        }}
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <p className="text-white text-sm font-medium mb-1">
              Order #ML-2847
            </p>
            <p className="text-white/80 text-xs">Estimated: 25 min</p>
          </div>
          <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center">
            <Package className="w-7 h-7 text-white" />
          </div>
        </div>

        <div className="space-y-4 mb-5">
          {[
            { label: "Confirmed", time: "2:15 PM", done: true },
            { label: "Preparing", time: "2:30 PM", done: true },
            { label: "Out for Delivery", time: "3:00 PM", done: true },
            { label: "Delivered", time: "Soon", done: false },
          ].map((step, i) => (
            <div key={i} className="flex items-center gap-3">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  step.done ? "bg-white" : "bg-white/30"
                }`}
                style={
                  step.done
                    ? {
                        boxShadow: "0 4px 12px rgba(255, 255, 255, 0.3)",
                      }
                    : {}
                }
              >
                {step.done && (
                  <CheckCircle2 className="w-5 h-5 text-teal-600" />
                )}
              </div>
              <div className="flex-1">
                <p
                  className={`text-sm ${
                    step.done ? "text-white font-medium" : "text-white/60"
                  }`}
                >
                  {step.label}
                </p>
                <p className="text-xs text-white/60">{step.time}</p>
              </div>
            </div>
          ))}
        </div>

        <Button
          className="w-full bg-white text-teal-600 hover:bg-white/90 rounded-xl font-medium"
          style={{
            boxShadow: "0 6px 16px rgba(255, 255, 255, 0.3)",
          }}
          onClick={() => onNavigate("order-detail")}
        >
          Track Live
        </Button>
      </div>

      {/* View All Orders */}
      <button
        onClick={() => onNavigate("all-orders")}
        className="w-full py-3 text-sm text-teal-600 font-medium"
      >
        View All Orders →
      </button>
    </div>
  );
}

function ProfileScreen({
  darkMode,
  onNavigate,
}: {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        darkMode={darkMode}
        title="Profile"
        onBack={() => onNavigate("home")}
      />

      {/* Profile Header - Using Reusable Component */}
      <ProfileHeader
        darkMode={darkMode}
        avatarUrl="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop"
        avatarFallback="SA"
        name="Sarah Anderson"
        subtitle="sarah@email.com"
        userId="ID: ML-USER-8472"
        onEditProfile={() => onNavigate("edit-profile")}
      />

      {/* CNS Card - Using Reusable Component */}
      <CNSCard
        darkMode={darkMode}
        cnsNumber="1234 5678 9012"
        validUntil="Dec 2025"
      />

      {/* Health Information - Using Reusable Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Health Information"
        items={[
          {
            icon: Heart,
            label: "Medical History",
            color: "rgb(239, 68, 68)",
            screen: "medical-history" as ScreenType,
          },
          {
            icon: AlertCircle,
            label: "Allergies",
            color: "rgb(251, 146, 60)",
            screen: "allergies" as ScreenType,
          },
          {
            icon: FileImage,
            label: "Medical Imagery",
            color: "rgb(99, 102, 241)",
            screen: "medical-imagery" as ScreenType,
          },
          {
            icon: Activity,
            label: "Connected Devices",
            color: "rgb(20, 184, 166)",
            screen: "connected-devices" as ScreenType,
          },
          {
            icon: Users,
            label: "Select Your GP",
            color: "rgb(59, 130, 246)",
            screen: "patient-select-gp" as ScreenType,
          },
          {
            icon: Pill,
            label: "Default Pharmacy",
            color: "rgb(168, 85, 247)",
            screen: "patient-select-pharmacy" as ScreenType,
          },
        ]}
        onNavigate={onNavigate}
      />

      {/* Rewards - Using Reusable Component */}
      <RewardCard darkMode={darkMode} onNavigate={onNavigate} />

      {/* Settings - Using Reusable Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Settings"
        items={[
          {
            icon: Bell,
            label: "Notifications",
            screen: "notifications-settings" as ScreenType,
          },
          {
            icon: MapPin,
            label: "Locations",
            screen: "locations-settings" as ScreenType,
          },
          {
            icon: ShieldCheck,
            label: "Privacy & Security",
            screen: "privacy-settings" as ScreenType,
          },
        ]}
        onNavigate={onNavigate}
      />

      {/* Support - Using Reusable Component */}
      <ProfileMenuGroup
        darkMode={darkMode}
        title="Support"
        items={[
          {
            icon: HelpCircle,
            label: "Help Center",
            screen: "help-center" as ScreenType,
          },
          {
            icon: MessageSquare,
            label: "Contact Support",
            screen: "contact-support" as ScreenType,
          },
        ]}
        onNavigate={onNavigate}
      />
    </div>
  );
}

// Placeholder screens for all the detail pages - these will render simple versions
// In a production app, these would be fully fleshed out

function AllAppointmentsScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="All Appointments"
        onBack={() => onNavigate("home")}
      />
      <div className="text-center text-muted-foreground py-20">
        <Calendar className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">All Appointments</p>
        <p className="text-sm">
          Complete appointment history and upcoming bookings
        </p>
      </div>
    </div>
  );
}

function AllPrescriptionsScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="All Prescriptions"
        onBack={() => onNavigate("prescriptions")}
      />
      <div className="text-center text-muted-foreground py-20">
        <Pill className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">All Prescriptions</p>
        <p className="text-sm">Complete medication history</p>
      </div>
    </div>
  );
}

function AllOrdersScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="All Orders" onBack={() => onNavigate("delivery")} />
      <div className="text-center text-muted-foreground py-20">
        <Package className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">All Orders</p>
        <p className="text-sm">Complete order history</p>
      </div>
    </div>
  );
}

function NewPrescriptionScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="New Prescription"
        onBack={() => onNavigate("prescriptions")}
      />
      <div className="space-y-4">
        <div>
          <Label>Medication Name</Label>
          <Input placeholder="Enter medication name" className="mt-2" />
        </div>
        <div>
          <Label>Dosage</Label>
          <Input placeholder="e.g., 500mg" className="mt-2" />
        </div>
        <div>
          <Label>Frequency</Label>
          <Input placeholder="e.g., 3 times daily" className="mt-2" />
        </div>
        <Button
          className="w-full rounded-xl"
          style={{
            background:
              "linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))",
            boxShadow: "0 6px 16px rgba(20, 184, 166, 0.3)",
          }}
        >
          Add Prescription
        </Button>
      </div>
    </div>
  );
}

function NewAppointmentScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Book Appointment"
        onBack={() => onNavigate("booking")}
      />
      <div className="text-center text-muted-foreground py-20">
        <Calendar className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">Select Date & Time</p>
        <p className="text-sm">Choose your preferred appointment slot</p>
      </div>
    </div>
  );
}

function MedicalHistoryScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Medical History"
        onBack={() => onNavigate("profile")}
      />
      <div className="text-center text-muted-foreground py-20">
        <Heart className="w-16 h-16 mx-auto mb-4 text-red-500" />
        <p className="text-lg mb-2">Medical History</p>
        <p className="text-sm">Your complete medical records</p>
      </div>
    </div>
  );
}

function AllergiesScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Allergies" onBack={() => onNavigate("profile")} />
      <div className="text-center text-muted-foreground py-20">
        <AlertCircle className="w-16 h-16 mx-auto mb-4 text-orange-500" />
        <p className="text-lg mb-2">Allergies & Reactions</p>
        <p className="text-sm">Manage your allergy information</p>
      </div>
    </div>
  );
}

function ConnectedDevicesScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Connected Devices"
        onBack={() => onNavigate("profile")}
      />
      <div className="text-center text-muted-foreground py-20">
        <Activity className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">Connected Devices</p>
        <p className="text-sm">Manage your health tracking devices</p>
      </div>
    </div>
  );
}

function NotificationsSettingsScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Notifications"
        onBack={() => onNavigate("profile")}
      />
      <div className="space-y-4">
        {[
          { label: "Appointment Reminders", enabled: true },
          { label: "Medication Reminders", enabled: true },
          { label: "Delivery Updates", enabled: true },
          { label: "Health Tips", enabled: false },
        ].map((setting) => (
          <div
            key={setting.label}
            className="flex items-center justify-between p-4 bg-white rounded-2xl shadow-md"
          >
            <span className="text-sm">{setting.label}</span>
            <Switch defaultChecked={setting.enabled} />
          </div>
        ))}
      </div>
    </div>
  );
}

function LocationsSettingsScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Locations" onBack={() => onNavigate("profile")} />
      <div className="text-center text-muted-foreground py-20">
        <MapPin className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">Saved Locations</p>
        <p className="text-sm">Manage your delivery addresses</p>
      </div>
    </div>
  );
}

function PrivacySettingsScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Privacy & Security"
        onBack={() => onNavigate("profile")}
      />
      <div className="text-center text-muted-foreground py-20">
        <ShieldCheck className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">Privacy & Security</p>
        <p className="text-sm">Manage your privacy settings</p>
      </div>
    </div>
  );
}

function HelpCenterScreen({
  onNavigate,
  userRole,
}: {
  onNavigate: (screen: ScreenType) => void;
  userRole?: UserRole;
}) {
  // Smart back button - goes to appropriate dashboard based on role
  const getBackScreen = () => {
    if (userRole === "doctor") return "doctor-profile-settings";
    if (userRole === "pharmacist") return "pharmacist-profile-settings";
    return "profile";
  };

  // Role-specific FAQ items
  const getFAQs = () => {
    if (userRole === "doctor") {
      return [
        {
          icon: Calendar,
          question: "How do I manage my availability?",
          answer: "Go to Manage Schedule in Quick Actions",
        },
        {
          icon: Video,
          question: "How do I start a video consultation?",
          answer: 'Click "Start Call" on any scheduled video appointment',
        },
        {
          icon: Pill,
          question: "How do I write prescriptions?",
          answer: "Use the Write Prescription quick action or patient details",
        },
        {
          icon: Users,
          question: "How do I view patient history?",
          answer: "Click on any patient in My Patients list",
        },
      ];
    } else if (userRole === "pharmacist") {
      return [
        {
          icon: Package,
          question: "How do I prepare an order?",
          answer: 'Click "Prepare Order" on any pending prescription',
        },
        {
          icon: Camera,
          question: "How do I scan QR codes?",
          answer: "Use the Scan QR quick action or bottom navigation",
        },
        {
          icon: Pill,
          question: "How do I check inventory?",
          answer: "Go to Inventory tab to view and manage stock",
        },
        {
          icon: MapPin,
          question: "How do I arrange delivery?",
          answer: "Use the Arrange Delivery quick action for ready orders",
        },
      ];
    } else {
      return [
        {
          icon: Calendar,
          question: "How do I book an appointment?",
          answer: 'Tap the Book tab or "New Appointment" button',
        },
        {
          icon: Video,
          question: "How do I join a video call?",
          answer: 'Click "Join Video Call" when appointment time arrives',
        },
        {
          icon: Pill,
          question: "How do I request medication?",
          answer: "Go to Prescriptions and tap on any active prescription",
        },
        {
          icon: Package,
          question: "How do I track my delivery?",
          answer: "Check the Delivery tab for order status and tracking",
        },
      ];
    }
  };

  const faqs = getFAQs();

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Help Center"
        onBack={() => onNavigate(getBackScreen())}
      />

      {/* Header */}
      <div className="text-center mb-8">
        <HelpCircle className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <h2 className="text-xl font-semibold mb-2">How can we help you?</h2>
        <p className="text-sm text-muted-foreground">
          Find answers to frequently asked questions
        </p>
      </div>

      {/* FAQs */}
      <div className="space-y-3">
        {faqs.map((faq, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl bg-white shadow-sm border border-gray-100"
          >
            <div className="flex gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{
                  backgroundColor: "rgba(20, 184, 166, 0.1)",
                }}
              >
                <faq.icon
                  className="w-5 h-5"
                  style={{ color: "rgb(20, 184, 166)" }}
                />
              </div>
              <div className="flex-1">
                <p className="font-medium text-sm mb-1">{faq.question}</p>
                <p className="text-xs text-muted-foreground">{faq.answer}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Contact Support CTA */}
      <div
        className="mt-8 p-5 rounded-2xl"
        style={{
          background:
            "linear-gradient(135deg, rgba(20, 184, 166, 0.1), rgba(6, 182, 212, 0.1))",
        }}
      >
        <p className="text-sm mb-3 text-center">Still need help?</p>
        <Button
          onClick={() => onNavigate("contact-support")}
          className="w-full rounded-xl"
          style={{
            background:
              "linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))",
            boxShadow: "0 4px 12px rgba(20, 184, 166, 0.3)",
          }}
        >
          <MessageSquare className="w-4 h-4 mr-2" />
          Contact Support
        </Button>
      </div>
    </div>
  );
}

function ContactSupportScreen({
  onNavigate,
  userRole,
}: {
  onNavigate: (screen: ScreenType) => void;
  userRole?: UserRole;
}) {
  // Smart back button - goes to appropriate dashboard based on role
  const getBackScreen = () => {
    if (userRole === "doctor") return "doctor-profile-settings";
    if (userRole === "pharmacist") return "pharmacist-profile-settings";
    return "profile";
  };

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Contact Support"
        onBack={() => onNavigate(getBackScreen())}
      />

      {/* Quick Contact Options */}
      <div className="mb-6">
        <p className="text-sm text-muted-foreground mb-3">Quick Contact</p>
        <div className="grid grid-cols-2 gap-3">
          <button className="p-4 rounded-2xl bg-white shadow-sm border border-gray-100 flex flex-col items-center gap-2 hover:border-teal-500 transition-colors">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: "rgba(20, 184, 166, 0.1)" }}
            >
              <Phone
                className="w-6 h-6"
                style={{ color: "rgb(20, 184, 166)" }}
              />
            </div>
            <span className="text-sm font-medium">Call Us</span>
            <span className="text-xs text-muted-foreground">+352 123 456</span>
          </button>
          <button className="p-4 rounded-2xl bg-white shadow-sm border border-gray-100 flex flex-col items-center gap-2 hover:border-teal-500 transition-colors">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: "rgba(20, 184, 166, 0.1)" }}
            >
              <Mail
                className="w-6 h-6"
                style={{ color: "rgb(20, 184, 166)" }}
              />
            </div>
            <span className="text-sm font-medium">Email Us</span>
            <span className="text-xs text-muted-foreground">
              support@mediloop.lu
            </span>
          </button>
        </div>
      </div>

      {/* Message Form */}
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Or send us a message</p>
        <div>
          <Label>Subject</Label>
          <Input placeholder="How can we help?" className="mt-2" />
        </div>
        <div>
          <Label>Message</Label>
          <textarea
            className="w-full mt-2 p-3 border rounded-xl min-h-[120px] focus:outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="Describe your issue..."
          />
        </div>
        <Button
          className="w-full rounded-xl"
          style={{
            background:
              "linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))",
            boxShadow: "0 6px 16px rgba(20, 184, 166, 0.3)",
          }}
        >
          <MessageSquare className="w-4 h-4 mr-2" />
          Send Message
        </Button>
      </div>

      {/* Response Time Info */}
      <div className="mt-6 p-4 rounded-2xl bg-gray-50">
        <div className="flex items-start gap-3">
          <Clock className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium mb-1">Response Time</p>
            <p className="text-xs text-muted-foreground">
              We typically respond within 2-4 hours during business hours (9 AM
              - 6 PM CET)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function EditProfileScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  const [profileImage, setProfileImage] = useState(
    "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop"
  );
  const [cnsCardFront, setCnsCardFront] = useState<string | null>(null);
  const [cnsCardBack, setCnsCardBack] = useState<string | null>(null);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const profileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const cnsFrontInputRef = useRef<HTMLInputElement>(null);
  const cnsBackInputRef = useRef<HTMLInputElement>(null);

  const handleProfileImageUpload = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setProfileImage(e.target?.result as string);
        setShowPhotoOptions(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCameraCapture = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setProfileImage(e.target?.result as string);
        setShowPhotoOptions(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCnsCardUpload = (
    side: "front" | "back",
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        if (side === "front") {
          setCnsCardFront(e.target?.result as string);
        } else {
          setCnsCardBack(e.target?.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Edit Profile" onBack={() => onNavigate("profile")} />
      <div className="space-y-4">
        {/* Profile Picture Section */}
        <div className="flex justify-center mb-6">
          <div className="relative">
            <Avatar className="h-24 w-24">
              <AvatarImage src={profileImage} />
              <AvatarFallback>SA</AvatarFallback>
            </Avatar>
            <button
              onClick={() => setShowPhotoOptions(!showPhotoOptions)}
              className="absolute bottom-0 right-0 p-2 bg-teal-600 rounded-full text-white"
              style={{
                boxShadow: "0 4px 12px rgba(20, 184, 166, 0.4)",
              }}
            >
              <Camera className="w-4 h-4" />
            </button>

            {/* Photo Options Menu */}
            {showPhotoOptions && (
              <div
                className="absolute top-full right-0 mt-2 rounded-2xl overflow-hidden z-10"
                style={{
                  background: "white",
                  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.12)",
                  minWidth: "180px",
                }}
              >
                <input
                  ref={profileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProfileImageUpload}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handleCameraCapture}
                  className="hidden"
                />
                <button
                  onClick={() => profileInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
                >
                  <Upload className="w-4 h-4 text-teal-600" />
                  <span className="text-sm">Upload Photo</span>
                </button>
                <div className="h-px bg-gray-100" />
                <button
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
                >
                  <Camera className="w-4 h-4 text-teal-600" />
                  <span className="text-sm">Take Photo</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div>
          <Label>Full Name</Label>
          <Input defaultValue="Sarah Anderson" className="mt-2" />
        </div>
        <div>
          <Label>Email</Label>
          <Input defaultValue="sarah@email.com" type="email" className="mt-2" />
        </div>
        <div>
          <Label>Phone</Label>
          <Input defaultValue="+352 123 456 789" type="tel" className="mt-2" />
        </div>

        {/* CNS Card Section */}
        <div className="pt-4">
          <Label className="text-base mb-3 block">CNS Card</Label>

          {/* Upload CNS Card Buttons */}
          {(!cnsCardFront || !cnsCardBack) && (
            <div className="grid grid-cols-2 gap-3 mb-4">
              <input
                ref={cnsFrontInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleCnsCardUpload("front", e)}
                className="hidden"
              />
              <input
                ref={cnsBackInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleCnsCardUpload("back", e)}
                className="hidden"
              />

              <button
                onClick={() => cnsFrontInputRef.current?.click()}
                className="p-4 rounded-2xl border-2 border-dashed border-gray-300 hover:border-teal-500 transition-colors"
              >
                <ScanLine className="w-6 h-6 mx-auto mb-2 text-teal-600" />
                <p className="text-xs text-gray-600">Scan Front</p>
              </button>

              <button
                onClick={() => cnsBackInputRef.current?.click()}
                className="p-4 rounded-2xl border-2 border-dashed border-gray-300 hover:border-teal-500 transition-colors"
              >
                <ScanLine className="w-6 h-6 mx-auto mb-2 text-teal-600" />
                <p className="text-xs text-gray-600">Scan Back</p>
              </button>
            </div>
          )}

          {/* CNS Card Display with Flip Animation */}
          {cnsCardFront && cnsCardBack && (
            <div
              className="relative w-full aspect-[1.586/1] cursor-pointer mb-4"
              style={{ perspective: "1000px" }}
              onClick={() => setIsCardFlipped(!isCardFlipped)}
            >
              <div
                className="absolute inset-0 transition-transform duration-700"
                style={{
                  transformStyle: "preserve-3d",
                  transform: isCardFlipped
                    ? "rotateY(180deg)"
                    : "rotateY(0deg)",
                }}
              >
                {/* Front Side */}
                <div
                  className="absolute inset-0 rounded-2xl overflow-hidden"
                  style={{
                    backfaceVisibility: "hidden",
                    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.15)",
                  }}
                >
                  <img
                    src={cnsCardFront}
                    alt="CNS Card Front"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 right-2 px-2 py-1 rounded-lg text-xs font-semibold bg-white/90">
                    Front
                  </div>
                </div>

                {/* Back Side */}
                <div
                  className="absolute inset-0 rounded-2xl overflow-hidden"
                  style={{
                    backfaceVisibility: "hidden",
                    transform: "rotateY(180deg)",
                    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.15)",
                  }}
                >
                  <img
                    src={cnsCardBack}
                    alt="CNS Card Back"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 right-2 px-2 py-1 rounded-lg text-xs font-semibold bg-white/90">
                    Back
                  </div>
                </div>
              </div>
            </div>
          )}

          {cnsCardFront && cnsCardBack && (
            <p className="text-xs text-gray-500 text-center mb-2">
              💡 Tap card to flip and view other side
            </p>
          )}
        </div>

        <Button
          className="w-full rounded-xl"
          style={{
            background:
              "linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))",
            boxShadow: "0 6px 16px rgba(20, 184, 166, 0.3)",
          }}
        >
          Save Changes
        </Button>
      </div>
    </div>
  );
}

function DoctorProfileScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Doctor Profile"
        onBack={() => onNavigate("booking")}
      />
      <div className="text-center text-muted-foreground py-20">
        <User className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">Dr. Emily Watson</p>
        <p className="text-sm">View doctor details and availability</p>
      </div>
    </div>
  );
}

function PrescriptionDetailScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Prescription Details"
        onBack={() => onNavigate("prescriptions")}
      />
      <div className="text-center text-muted-foreground py-20">
        <Pill className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">Amoxicillin 500mg</p>
        <p className="text-sm">Detailed prescription information</p>
      </div>
    </div>
  );
}

function OrderDetailScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenType) => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader
        title="Order Details"
        onBack={() => onNavigate("delivery")}
      />
      <div className="text-center text-muted-foreground py-20">
        <Package className="w-16 h-16 mx-auto mb-4 text-teal-600" />
        <p className="text-lg mb-2">Order #ML-2847</p>
        <p className="text-sm">Detailed order information and tracking</p>
      </div>
    </div>
  );
}

// ====================================================================
// DOCTOR DASHBOARD
// ====================================================================
function DoctorDashboard({
  darkMode,
  onNavigate,
  onMenuOpen,
  onNotificationsOpen,
}: {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
  onMenuOpen: () => void;
  onNotificationsOpen: () => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <img src={mediloopLogo} alt="Mediloop" className="h-8 w-auto" />
          <span
            className="text-lg font-semibold"
            style={{
              color: darkMode ? "white" : "black",
            }}
          >
            Mediloop
          </span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onNotificationsOpen}
            className="relative p-2.5 rounded-full transition-all hover:scale-105"
            style={{
              background: darkMode ? "rgba(255, 255, 255, 0.1)" : "white",
              boxShadow: darkMode
                ? "0 4px 12px rgba(20, 184, 166, 0.2)"
                : "0 4px 12px rgba(0, 0, 0, 0.08)",
            }}
          >
            <Bell
              className="w-5 h-5"
              style={{ color: darkMode ? "white" : "rgb(75, 85, 99)" }}
            />
            <NotificationBadge count={5} darkMode={darkMode} />
          </button>
          <button
            onClick={onMenuOpen}
            className="p-2.5 rounded-full transition-all hover:scale-105"
            style={{
              background: darkMode ? "rgba(255, 255, 255, 0.1)" : "white",
              boxShadow: darkMode
                ? "0 4px 12px rgba(20, 184, 166, 0.2)"
                : "0 4px 12px rgba(0, 0, 0, 0.08)",
            }}
          >
            <Menu
              className="w-5 h-5"
              style={{ color: darkMode ? "white" : "rgb(75, 85, 99)" }}
            />
          </button>
        </div>
      </div>

      {/* Greeting */}
      <div className="mb-6">
        <p
          className="text-sm"
          style={{
            color: darkMode ? "rgb(148, 163, 184)" : "rgb(107, 114, 128)",
          }}
        >
          Good morning, Dr.
        </p>
        <h2
          className="text-2xl mt-1"
          style={{ color: darkMode ? "white" : "inherit" }}
        >
          Emily Watson
        </h2>
      </div>

      {/* Today's Stats Card */}
      <div
        className="mb-8 p-8 rounded-[2rem] overflow-hidden transition-all duration-500 hover:scale-105"
        style={{
          background:
            "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
          boxShadow: `
            0 20px 40px rgba(20, 184, 166, 0.35),
            0 10px 20px rgba(6, 182, 212, 0.25),
            0 0 25px rgba(20, 184, 166, 0.15),
            inset 0 1px 2px rgba(255, 255, 255, 0.3)
          `,
        }}
      >
        <h3
          className="text-white mb-6 text-xl font-semibold"
          style={{
            textShadow: "0 2px 10px rgba(0, 0, 0, 0.2)",
          }}
        >
          Today's Overview
        </h3>
        <div className="grid grid-cols-2 gap-4">
          {[
            { icon: Calendar, label: "Appointments", value: "12" },
            { icon: Users, label: "Patients", value: "8" },
            { icon: Video, label: "Video Calls", value: "5" },
            { icon: FileText, label: "Prescriptions", value: "15" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="p-5 rounded-3xl backdrop-blur-md text-white border-2 border-white/30 transition-all duration-300 hover:scale-110 hover:-translate-y-2 flex flex-col items-center gap-3"
              style={{
                background: "rgba(255, 255, 255, 0.15)",
                boxShadow:
                  "0 10px 30px rgba(0, 0, 0, 0.2), inset 0 1px 2px rgba(255, 255, 255, 0.3)",
              }}
            >
              <stat.icon
                className="w-8 h-8"
                style={{
                  filter: "drop-shadow(0 4px 8px rgba(0, 0, 0, 0.2))",
                }}
              />
              <div className="text-center">
                <p className="text-3xl font-bold mb-1">{stat.value}</p>
                <p className="text-sm opacity-90">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Upcoming Appointments */}
      <div className="mb-6">
        <div className="flex justify-between items-center mb-4">
          <h3
            className="text-lg"
            style={{ color: darkMode ? "white" : "inherit" }}
          >
            Next Appointments
          </h3>
          <button
            onClick={() => onNavigate("doctor-appointments")}
            className="text-sm"
            style={{ color: "rgb(20, 184, 166)" }}
          >
            View All
          </button>
        </div>
        <div className="space-y-4">
          {[
            {
              time: "10:00 AM",
              patient: "John Smith",
              type: "Video Call",
              status: "In 15 min",
              urgent: true,
            },
            {
              time: "11:30 AM",
              patient: "Sarah Johnson",
              type: "In-person",
              status: "Scheduled",
              urgent: false,
            },
            {
              time: "2:00 PM",
              patient: "Mike Chen",
              type: "Video Call",
              status: "Scheduled",
              urgent: false,
            },
          ].map((apt, idx) => (
            <div
              key={idx}
              className="p-5 rounded-3xl transition-all hover:scale-[1.02]"
              style={{
                background: darkMode ? "rgba(255, 255, 255, 0.05)" : "white",
                backdropFilter: darkMode ? "blur(20px)" : "none",
                boxShadow: darkMode
                  ? "0 12px 24px rgba(0, 0, 0, 0.3)"
                  : "0 12px 24px rgba(0, 0, 0, 0.08)",
                border: darkMode
                  ? "1px solid rgba(255, 255, 255, 0.1)"
                  : "none",
              }}
            >
              <div className="flex gap-4">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: "rgba(20, 184, 166, 0.2)",
                    boxShadow: "0 4px 12px rgba(20, 184, 166, 0.3)",
                  }}
                >
                  {apt.type === "Video Call" ? (
                    <Video
                      className="w-8 h-8"
                      style={{ color: "rgb(20, 184, 166)" }}
                    />
                  ) : (
                    <User
                      className="w-8 h-8"
                      style={{ color: "rgb(20, 184, 166)" }}
                    />
                  )}
                </div>
                <div className="flex-1">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p
                        className="text-sm font-medium"
                        style={{ color: darkMode ? "white" : "inherit" }}
                      >
                        {apt.patient}
                      </p>
                      <p
                        className="text-xs"
                        style={{
                          color: darkMode
                            ? "rgb(148, 163, 184)"
                            : "rgb(107, 114, 128)",
                        }}
                      >
                        {apt.time} • {apt.type}
                      </p>
                    </div>
                    <Badge
                      className="text-xs border-0"
                      style={{
                        background: apt.urgent
                          ? "rgba(239, 68, 68, 0.2)"
                          : "rgba(20, 184, 166, 0.2)",
                        color: apt.urgent
                          ? "rgb(239, 68, 68)"
                          : "rgb(20, 184, 166)",
                      }}
                    >
                      {apt.status}
                    </Badge>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={() =>
                        onNavigate(
                          apt.type === "Video Call"
                            ? "doctor-video-call"
                            : "doctor-patient-detail"
                        )
                      }
                      className="flex-1 rounded-xl text-sm py-2 px-4 transition-all hover:scale-105"
                      style={{
                        background:
                          "linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))",
                        boxShadow: "0 4px 12px rgba(20, 184, 166, 0.4)",
                        color: "white",
                        border: "none",
                        fontWeight: "500",
                      }}
                    >
                      {apt.type === "Video Call"
                        ? "Start Call"
                        : "View Details"}
                    </button>
                    <button
                      onClick={() => onNavigate("doctor-consultation-notes")}
                      className="p-2 rounded-xl transition-all hover:scale-105"
                      style={{
                        background: darkMode
                          ? "rgba(255, 255, 255, 0.1)"
                          : "rgb(243, 244, 246)",
                        border: "none",
                      }}
                    >
                      <FileText
                        className="w-5 h-5"
                        style={{
                          color: darkMode ? "white" : "rgb(75, 85, 99)",
                        }}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="mb-6">
        <h3
          className="text-lg mb-4"
          style={{ color: darkMode ? "white" : "inherit" }}
        >
          Quick Actions
        </h3>
        <div className="grid grid-cols-2 gap-3">
          {[
            {
              icon: Pill,
              label: "Write Prescription",
              color: "rgb(20, 184, 166)",
              screen: "doctor-write-prescription",
            },
            {
              icon: MessageSquare,
              label: "Messages",
              color: "rgb(34, 197, 94)",
              screen: "doctor-messages",
            },
            {
              icon: Mail,
              label: "Referral Letter",
              color: "rgb(251, 146, 60)",
              screen: "doctor-referral-letter",
            },
            {
              icon: FileText,
              label: "Add Notes",
              color: "rgb(59, 130, 246)",
              screen: "doctor-consultation-notes",
            },
            {
              icon: FileImage,
              label: "Medical Imagery",
              color: "rgb(99, 102, 241)",
              screen: "doctor-patient-imagery",
            },
            {
              icon: Calendar,
              label: "Manage Schedule",
              color: "rgb(168, 85, 247)",
              screen: "doctor-availability",
            },
          ].map((action) => (
            <button
              key={action.label}
              onClick={() => onNavigate(action.screen as ScreenType)}
              className="p-5 rounded-3xl transition-all hover:scale-105"
              style={{
                background: darkMode ? "rgba(255, 255, 255, 0.05)" : "white",
                backdropFilter: darkMode ? "blur(20px)" : "none",
                boxShadow: darkMode
                  ? "0 8px 16px rgba(0, 0, 0, 0.3)"
                  : "0 8px 16px rgba(0, 0, 0, 0.06)",
                border: darkMode
                  ? "1px solid rgba(255, 255, 255, 0.1)"
                  : "none",
              }}
            >
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3"
                style={{
                  backgroundColor: `${action.color}20`,
                  boxShadow: `0 4px 12px ${action.color}30`,
                }}
              >
                <action.icon
                  className="w-6 h-6"
                  style={{ color: action.color }}
                />
              </div>
              <p
                className="text-sm text-center"
                style={{ color: darkMode ? "white" : "inherit" }}
              >
                {action.label}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ====================================================================
// PHARMACIST DASHBOARD
// ====================================================================
function PharmacistDashboard({
  darkMode,
  onNavigate,
  onMenuOpen,
  onNotificationsOpen,
}: {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
  onMenuOpen: () => void;
  onNotificationsOpen: () => void;
}) {
  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <img src={mediloopLogo} alt="Mediloop" className="h-8 w-auto" />
          <span
            className="text-lg font-semibold"
            style={{
              color: darkMode ? "white" : "black",
            }}
          >
            Mediloop
          </span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onNotificationsOpen}
            className="relative p-2.5 rounded-full transition-all hover:scale-105"
            style={{
              background: darkMode ? "rgba(255, 255, 255, 0.1)" : "white",
              boxShadow: darkMode
                ? "0 4px 12px rgba(20, 184, 166, 0.2)"
                : "0 4px 12px rgba(0, 0, 0, 0.08)",
            }}
          >
            <Bell
              className="w-5 h-5"
              style={{ color: darkMode ? "white" : "rgb(75, 85, 99)" }}
            />
            <NotificationBadge count={4} darkMode={darkMode} />
          </button>
          <button
            onClick={onMenuOpen}
            className="p-2.5 rounded-full transition-all hover:scale-105"
            style={{
              background: darkMode ? "rgba(255, 255, 255, 0.1)" : "white",
              boxShadow: darkMode
                ? "0 4px 12px rgba(20, 184, 166, 0.2)"
                : "0 4px 12px rgba(0, 0, 0, 0.08)",
            }}
          >
            <Menu
              className="w-5 h-5"
              style={{ color: darkMode ? "white" : "rgb(75, 85, 99)" }}
            />
          </button>
        </div>
      </div>

      {/* Greeting */}
      <div className="mb-6">
        <p
          className="text-sm"
          style={{
            color: darkMode ? "rgb(148, 163, 184)" : "rgb(107, 114, 128)",
          }}
        >
          Good morning
        </p>
        <h2
          className="text-2xl mt-1"
          style={{ color: darkMode ? "white" : "inherit" }}
        >
          Alex Martinez
        </h2>
      </div>

      {/* Today's Stats Card */}
      <div
        className="mb-8 p-8 rounded-[2rem] overflow-hidden transition-all duration-500 hover:scale-105"
        style={{
          background:
            "linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))",
          boxShadow: `
            0 20px 40px rgba(20, 184, 166, 0.35),
            0 10px 20px rgba(6, 182, 212, 0.25),
            0 0 25px rgba(20, 184, 166, 0.15),
            inset 0 1px 2px rgba(255, 255, 255, 0.3)
          `,
        }}
      >
        <h3
          className="text-white mb-6 text-xl font-semibold"
          style={{
            textShadow: "0 2px 10px rgba(0, 0, 0, 0.2)",
          }}
        >
          Today's Overview
        </h3>
        <div className="grid grid-cols-2 gap-4">
          {[
            { icon: Package, label: "Orders", value: "23" },
            { icon: CheckCircle2, label: "Fulfilled", value: "18" },
            { icon: Clock, label: "Pending", value: "5" },
            { icon: Pill, label: "Prescriptions", value: "31" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="p-5 rounded-3xl backdrop-blur-md text-white border-2 border-white/30 transition-all duration-300 hover:scale-110 hover:-translate-y-2 flex flex-col items-center gap-3"
              style={{
                background: "rgba(255, 255, 255, 0.15)",
                boxShadow:
                  "0 10px 30px rgba(0, 0, 0, 0.2), inset 0 1px 2px rgba(255, 255, 255, 0.3)",
              }}
            >
              <stat.icon
                className="w-8 h-8"
                style={{
                  filter: "drop-shadow(0 4px 8px rgba(0, 0, 0, 0.2))",
                }}
              />
              <div className="text-center">
                <p className="text-3xl font-bold mb-1">{stat.value}</p>
                <p className="text-sm opacity-90">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pending Orders */}
      <div className="mb-6">
        <div className="flex justify-between items-center mb-4">
          <h3
            className="text-lg"
            style={{ color: darkMode ? "white" : "inherit" }}
          >
            Pending Orders
          </h3>
          <button
            onClick={() => onNavigate("pharmacist-orders")}
            className="text-sm"
            style={{ color: "rgb(20, 184, 166)" }}
          >
            View All
          </button>
        </div>
        <div className="space-y-4">
          {[
            {
              id: "RX-1247",
              patient: "Emma Wilson",
              items: ["Amoxicillin 500mg x30", "Ibuprofen 400mg x20"],
              time: "5 min ago",
              urgent: true,
            },
            {
              id: "RX-1248",
              patient: "Robert Lee",
              items: ["Lisinopril 10mg x30"],
              time: "12 min ago",
              urgent: false,
            },
            {
              id: "RX-1249",
              patient: "Lisa Brown",
              items: ["Metformin 500mg x60", "Vitamin D x30"],
              time: "25 min ago",
              urgent: false,
            },
          ].map((order) => (
            <div
              key={order.id}
              className="p-5 rounded-3xl transition-all hover:scale-[1.02]"
              style={{
                background: darkMode ? "rgba(255, 255, 255, 0.05)" : "white",
                backdropFilter: darkMode ? "blur(20px)" : "none",
                boxShadow: darkMode
                  ? "0 12px 24px rgba(0, 0, 0, 0.3)"
                  : "0 12px 24px rgba(0, 0, 0, 0.08)",
                border: darkMode
                  ? "1px solid rgba(255, 255, 255, 0.1)"
                  : "none",
              }}
            >
              <div className="flex gap-4">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: "rgba(20, 184, 166, 0.2)",
                    boxShadow: "0 4px 12px rgba(20, 184, 166, 0.3)",
                  }}
                >
                  <Pill
                    className="w-8 h-8"
                    style={{ color: "rgb(20, 184, 166)" }}
                  />
                </div>
                <div className="flex-1">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p
                        className="text-sm font-medium"
                        style={{ color: darkMode ? "white" : "inherit" }}
                      >
                        {order.patient}
                      </p>
                      <p
                        className="text-xs"
                        style={{
                          color: darkMode
                            ? "rgb(148, 163, 184)"
                            : "rgb(107, 114, 128)",
                        }}
                      >
                        {order.id} • {order.time}
                      </p>
                    </div>
                    {order.urgent && (
                      <Badge
                        className="text-xs border-0"
                        style={{
                          background: "rgba(239, 68, 68, 0.2)",
                          color: "rgb(239, 68, 68)",
                        }}
                      >
                        Urgent
                      </Badge>
                    )}
                  </div>
                  <div className="mb-3">
                    {order.items.map((item, idx) => (
                      <p
                        key={idx}
                        className="text-xs"
                        style={{
                          color: darkMode
                            ? "rgb(148, 163, 184)"
                            : "rgb(107, 114, 128)",
                        }}
                      >
                        • {item}
                      </p>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onNavigate("pharmacist-prepare-order")}
                      className="flex-1 rounded-xl text-sm py-2 px-4 transition-all hover:scale-105"
                      style={{
                        background:
                          "linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))",
                        boxShadow: "0 4px 12px rgba(20, 184, 166, 0.4)",
                        color: "white",
                        border: "none",
                        fontWeight: "500",
                      }}
                    >
                      Prepare Order
                    </button>
                    <button
                      onClick={() => onNavigate("contact-support")}
                      className="p-2 rounded-xl transition-all hover:scale-105"
                      style={{
                        background: darkMode
                          ? "rgba(255, 255, 255, 0.1)"
                          : "rgb(243, 244, 246)",
                        border: "none",
                      }}
                    >
                      <Phone
                        className="w-5 h-5"
                        style={{
                          color: darkMode ? "white" : "rgb(75, 85, 99)",
                        }}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="mb-6">
        <h3
          className="text-lg mb-4"
          style={{ color: darkMode ? "white" : "inherit" }}
        >
          Quick Actions
        </h3>
        <div className="grid grid-cols-2 gap-3">
          {[
            {
              icon: Camera,
              label: "Scan QR Code",
              color: "rgb(20, 184, 166)",
              screen: "pharmacist-scan-qr",
            },
            {
              icon: MessageSquare,
              label: "Messages",
              color: "rgb(34, 197, 94)",
              screen: "pharmacist-messages",
            },
            {
              icon: Search,
              label: "Check Stock",
              color: "rgb(59, 130, 246)",
              screen: "pharmacist-inventory",
            },
            {
              icon: Package,
              label: "Ready for Pickup",
              color: "rgb(168, 85, 247)",
              screen: "pharmacist-orders",
            },
            {
              icon: MapPin,
              label: "Arrange Delivery",
              color: "rgb(236, 72, 153)",
              screen: "pharmacist-delivery",
            },
            {
              icon: FileText,
              label: "Prescriptions",
              color: "rgb(251, 146, 60)",
              screen: "pharmacist-prescriptions",
            },
          ].map((action) => (
            <button
              key={action.label}
              onClick={() => onNavigate(action.screen as ScreenType)}
              className="p-5 rounded-3xl transition-all hover:scale-105"
              style={{
                background: darkMode ? "rgba(255, 255, 255, 0.05)" : "white",
                backdropFilter: darkMode ? "blur(20px)" : "none",
                boxShadow: darkMode
                  ? "0 8px 16px rgba(0, 0, 0, 0.3)"
                  : "0 8px 16px rgba(0, 0, 0, 0.06)",
                border: darkMode
                  ? "1px solid rgba(255, 255, 255, 0.1)"
                  : "none",
              }}
            >
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3"
                style={{
                  backgroundColor: `${action.color}20`,
                  boxShadow: `0 4px 12px ${action.color}30`,
                }}
              >
                <action.icon
                  className="w-6 h-6"
                  style={{ color: action.color }}
                />
              </div>
              <p
                className="text-sm text-center"
                style={{ color: darkMode ? "white" : "inherit" }}
              >
                {action.label}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
