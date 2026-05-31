import React, { useState, lazy, Suspense, useEffect } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { LanguageProvider } from './contexts/LanguageContext';
import { CartProvider } from './contexts/CartContext';
import { ListsProvider } from './contexts/ListsContext';
import { AuthProvider } from './components/AuthContext';
import { Toaster } from './components/ui/sonner';
import { CountrySelector } from './components/CountrySelector';
import { ScrollToTop } from './components/ScrollToTop';
import { CookieBanner } from './components/CookieBanner';
import { OnboardingAlert } from './components/OnboardingAlert';
import { cleanupInvalidDrafts } from './utils/draftUtils';

// Layout Components (keep these as regular imports)
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { DebugPanel } from './components/DebugPanel';

// Build: 2024-12-25 14:30 UTC - Simplified translations
// Home Page Sections (keep these as regular imports for the home page)
import { HeroSection } from './components/HeroSection';
import { FeaturesSection } from './components/FeaturesSection';
import { StepsSection } from './components/StepsSection';
import { TestimonialsSection } from './components/TestimonialsSection';
import { StatsSection } from './components/StatsSection';
import { PartnerNetworkSection } from './components/PartnerNetworkSection';
import { LoyaltyProgramSection } from './components/LoyaltyProgramSection';
import { FAQSection } from './components/FAQSection';
import { NewsletterSection } from './components/NewsletterSection';

// Lazy load all other pages
const TestDBConnection = lazy(() => import('./components/TestDBConnection').then(m => ({ default: m.TestDBConnection })));
const MobileAppScreens = lazy(() => import('./components/mobile/MobileAppScreens').then(m => ({ default: m.MobileAppScreens })));
const ContactPage = lazy(() => import('./components/ContactPage').then(m => ({ default: m.ContactPage })));
const RewardsPage = lazy(() => import('./components/RewardsPage').then(m => ({ default: m.RewardsPage })));
const SetupGuidePage = lazy(() => import('./components/SetupGuidePage').then(m => ({ default: m.SetupGuidePage })));
const AboutPage = lazy(() => import('./components/AboutPage').then(m => ({ default: m.AboutPage })));
const HowItWorksPage = lazy(() => import('./components/HowItWorksPage').then(m => ({ default: m.HowItWorksPage })));
const ForPatientsPage = lazy(() => import('./components/ForPatientsPage').then(m => ({ default: m.ForPatientsPage })));
const ForHealthcareProvidersPage = lazy(() => import('./components/ForHealthcareProvidersPage').then(m => ({ default: m.ForHealthcareProvidersPage })));
const ForPharmacistsPage = lazy(() => import('./components/ForPharmacistsPage').then(m => ({ default: m.ForPharmacistsPage })));
const TeleconsultationsPage = lazy(() => import('./components/TeleconsultationsPage').then(m => ({ default: m.TeleconsultationsPage })));
const PrescriptionManagementPage = lazy(() => import('./components/PrescriptionManagementPage').then(m => ({ default: m.PrescriptionManagementPage })));
const MedicationDeliveryPage = lazy(() => import('./components/MedicationDeliveryPage').then(m => ({ default: m.MedicationDeliveryPage })));
const ChronicCareManagementPage = lazy(() => import('./components/ChronicCareManagementPage').then(m => ({ default: m.ChronicCareManagementPage })));
const ForHealthOrganizationsPage = lazy(() => import('./components/ForHealthOrganizationsPage').then(m => ({ default: m.ForHealthOrganizationsPage })));
const BecomeAPartnerPage = lazy(() => import('./components/BecomeAPartnerPage').then(m => ({ default: m.BecomeAPartnerPage })));
const SupplierPortalEntryPage = lazy(() =>
  import('./components/providers/SupplierPortalEntryPage').then((m) => ({ default: m.SupplierPortalEntryPage })),
);
const PharmacySolutionsGatewayPage = lazy(() =>
  import('./components/providers/PharmacySolutionsGatewayPage').then((m) => ({ default: m.PharmacySolutionsGatewayPage })),
);
const ClinicsHospitalsGatewayPage = lazy(() =>
  import('./components/providers/ClinicsHospitalsGatewayPage').then((m) => ({ default: m.ClinicsHospitalsGatewayPage })),
);
const PartnerProgramGatewayPage = lazy(() =>
  import('./components/providers/PartnerProgramGatewayPage').then((m) => ({ default: m.PartnerProgramGatewayPage })),
);
const PartnerApplicationFormPage = lazy(() =>
  import('./components/providers/PartnerApplicationFormPage').then((m) => ({
    default: m.PartnerApplicationFormPage,
  })),
);
const DevelopersTransitionPage = lazy(() =>
  import("./components/PublicAppTransitionPage").then((m) => ({
    default: m.DevelopersTransitionPage,
  })),
);
const DeveloperDocsPage = lazy(() =>
  import("./components/developers/DeveloperDocsPage").then((m) => ({
    default: m.DeveloperDocsPage,
  })),
);
const CareersPage = lazy(() =>
  import("./components/CareersPage").then((m) => ({ default: m.CareersPage })),
);
const ProductsPage = lazy(() =>
  import("./components/ProductsPage").then((m) => ({ default: m.ProductsPage })),
);

/** Dev-only: show original Figma pages at legacy paths for side-by-side comparison with Next apps. */
const showLegacyPublicPages = import.meta.env.DEV;
const WhyWeCarePage = lazy(() => import('./components/WhyWeCarePage').then(m => ({ default: m.WhyWeCarePage })));
const WhyMedloopPage = lazy(() => import('./components/WhyMedloopPage').then(m => ({ default: m.WhyMedloopPage })));
const AboutUsPage = lazy(() => import('./components/AboutUsPage').then(m => ({ default: m.AboutUsPage })));
const CareersTransitionPage = lazy(() =>
  import("./components/PublicAppTransitionPage").then((m) => ({
    default: m.CareersTransitionPage,
  })),
);
const CulturePage = lazy(() => import('./components/CulturePage').then(m => ({ default: m.CulturePage })));
const BlogPage = lazy(() => import('./components/BlogPage').then(m => ({ default: m.BlogPage })));
const ArticlePage = lazy(() => import('./components/ArticlePage').then(m => ({ default: m.ArticlePage })));
const JobDetailsTransitionPage = lazy(() =>
  import("./components/PublicAppTransitionPage").then((m) => ({
    default: m.JobDetailsTransitionPage,
  })),
);
const JobDetailsPage = lazy(() =>
  import("./components/JobDetailsPage").then((m) => ({ default: m.JobDetailsPage })),
);
const JobApplicationPage = lazy(() => import('./components/JobApplicationPage').then(m => ({ default: m.JobApplicationPage })));
const JobApplicationTransitionPage = lazy(() =>
  import("./components/PublicAppTransitionPage").then((m) => ({
    default: m.JobApplicationTransitionPage,
  })),
);
const SafetyPage = lazy(() => import('./components/SafetyPage').then(m => ({ default: m.SafetyPage })));
const GuidelinesPage = lazy(() => import('./components/GuidelinesPage').then(m => ({ default: m.GuidelinesPage })));
const HelpCenterPage = lazy(() => import('./components/HelpCenterPage').then(m => ({ default: m.HelpCenterPage })));
const HelpArticlePage = lazy(() => import('./components/HelpArticlePage').then(m => ({ default: m.HelpArticlePage })));
const MarketplaceTransitionPage = lazy(() =>
  import("./components/PublicAppTransitionPage").then((m) => ({
    default: m.MarketplaceTransitionPage,
  })),
);
const ProductDetailTransitionPage = lazy(() =>
  import("./components/PublicAppTransitionPage").then((m) => ({
    default: m.ProductDetailTransitionPage,
  })),
);
const MyListsPage = lazy(() => import('./components/MyListsPage').then(m => ({ default: m.MyListsPage })));
const MyPrescriptionOrdersPage = lazy(() =>
  import('../modules/ecommerce/prescription-orders/pages/MyPrescriptionOrdersPage').then(
    (m) => ({ default: m.MyPrescriptionOrdersPage }),
  ),
);
const PrescriptionOrderDetailPage = lazy(() =>
  import('../modules/ecommerce/prescription-orders/pages/PrescriptionOrderDetailPage').then(
    (m) => ({ default: m.PrescriptionOrderDetailPage }),
  ),
);
const PressPage = lazy(() => import('./components/PressPage').then(m => ({ default: m.PressPage })));
const PressAdmin = lazy(() => import('./components/admin/PressAdmin'));
const PrivacyPolicyPage = lazy(() => import('./components/PrivacyPolicyPage').then(m => ({ default: m.PrivacyPolicyPage })));
const TermsOfServicePage = lazy(() => import('./components/TermsOfServicePage').then(m => ({ default: m.TermsOfServicePage })));
const CookieSettingsPage = lazy(() => import('./components/CookieSettingsPage').then(m => ({ default: m.CookieSettingsPage })));
const LegalNoticePage = lazy(() => import('./components/LegalNoticePage').then(m => ({ default: m.LegalNoticePage })));

// Seed Jobs Page
const SeedJobsPage = lazy(() => import('./components/SeedJobsPage').then(m => ({ default: m.SeedJobsPage })));

// Auth Pages
const AuthPage = lazy(() => import('./components/AuthPage'));
const LoginPage = lazy(() => import('./components/LoginPage'));
const SignupPage = lazy(() => import('./components/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./components/ForgotPasswordPage'));
const LoginTroubleshoot = lazy(() => import('./components/LoginTroubleshoot'));

// Debug Pages
const DebugAuth = lazy(() => import('./pages/DebugAuth'));
const AuthTestPage = lazy(() => import('./components/AuthTestPage'));
const DatabaseArchitecturePage = lazy(() => import('./components/DatabaseArchitecturePage'));

// Dashboard Pages
const UserDashboard = lazy(() => import('./pages/UserDashboard'));
const SearchResults = lazy(() => import('./pages/SearchResults'));
const PatientDashboard = lazy(() => import('./components/patient-dashboard/PatientDashboard'));

// Candidate Portal
const RecruitmentDashboard = lazy(() => import('./pages/RecruitmentDashboard'));
const RecruitmentLoginPage = lazy(() => import('./components/RecruitmentLoginPage'));
const MyApplications = lazy(() => import('./pages/MyApplications'));
const InterviewSchedule = lazy(() => import('./pages/InterviewSchedule'));
const CandidateDocuments = lazy(() => import('./pages/CandidateDocuments'));
const CandidateMessages = lazy(() => import('./pages/CandidateMessages'));

// HR Portal
const HRLoginPage = lazy(() => import('./components/HRLoginPage'));
const HRRegisterPage = lazy(() => import('./components/HRRegisterPage'));
const HRAuthPage = lazy(() => import('./components/HRAuthPage').then(m => ({ default: m.HRAuthPage })));
const HRDashboard = lazy(() => import('./pages/HRDashboard'));
const HRJobs = lazy(() => import('./pages/HRJobs'));
const HRJobsPublic = lazy(() => import('./pages/HRJobsPublic'));
const HRCandidates = lazy(() => import('./pages/HRCandidates'));
const HRInterviews = lazy(() => import('./pages/HRInterviews'));
const HRAvailability = lazy(() => import('./pages/HRAvailability'));
const HREmployees = lazy(() => import('./pages/HREmployees'));
const HROrganization = lazy(() => import('./pages/HROrganization'));

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

function DashboardRedirect({ path }: { path: string }) {
  useEffect(() => {
    window.location.href = `${DASHBOARD_URL}${path}`;
  }, [path]);
  return <LoadingFallback />;
}

// Loading component
function LoadingFallback() {
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)'
    }}>
      <div style={{
        background: 'white',
        borderRadius: '16px',
        padding: '40px',
        textAlign: 'center',
        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)'
      }}>
        <div style={{ fontSize: '3em', marginBottom: '20px' }}>🏥</div>
        <div style={{ color: '#0f766e', fontSize: '1.2em', fontWeight: '600' }}>
          Loading Mediloop...
        </div>
      </div>
    </div>
  );
}

// Home Page Component
function HomePage() {
  return (
    <>
      <Header />
      
      {/* Debug Panel - floating button with all debug tools */}
      <DebugPanel />
      
      <main>
        <HeroSection />
        <FeaturesSection />
        <StepsSection />
        <TestimonialsSection />
        <StatsSection />
        <PartnerNetworkSection />
        <LoyaltyProgramSection />
        <FAQSection />
        <NewsletterSection />
      </main>
      <Footer />
    </>
  );
}

// Public Page Layout
function PublicPageLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main>{children}</main>
      <Footer />
    </>
  );
}

function LegacyOrTransitionPage({
  legacy,
  transition: Transition,
}: {
  legacy: React.ReactNode;
  transition: React.ComponentType;
}) {
  return showLegacyPublicPages ? legacy : <Transition />;
}

export default function App() {
  const [countrySelected, setCountrySelected] = useState(false);
  const [countryDialogOpen, setCountryDialogOpen] = useState(true);

  // Clean up invalid drafts on app load
  useEffect(() => {
    console.log('🧹 Running draft cleanup on app initialization...');
    const removedCount = cleanupInvalidDrafts();
    if (removedCount > 0) {
      console.log(`✅ Cleaned up ${removedCount} invalid draft(s)`);
    }
  }, []);

  const handleCountrySelected = (country: string) => {
    setCountrySelected(true);
    setCountryDialogOpen(false);
  };

  return (
    <LanguageProvider>
      <CartProvider>
        <ListsProvider>
          <AuthProvider>
            <Router>
              <ScrollToTop />
              <Toaster position="top-right" />
              <CookieBanner />
              <OnboardingAlert />
              
              <CountrySelector
                open={countryDialogOpen}
                onCountrySelected={handleCountrySelected}
                onOpenChange={setCountryDialogOpen}
              />

              <Routes>
                {/* Home */}
                <Route path="/" element={<HomePage />} />
                
                {/* Auth Routes — redirect to dashboard app for main login/signup */}
                <Route path="/auth" element={<DashboardRedirect path="/login" />} />
                <Route path="/login" element={<DashboardRedirect path="/login" />} />
                <Route path="/signup" element={<DashboardRedirect path="/signup" />} />
                <Route path="/forgot-password" element={<DashboardRedirect path="/reset-password" />} />
                <Route path="/login-troubleshoot" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LoginTroubleshoot /></PublicPageLayout></Suspense>} />
                
                {/* Test DB Connection */}
                <Route path="/test-db" element={<Suspense fallback={<LoadingFallback />}><TestDBConnection /></Suspense>} />
                
                {/* Mobile App Screens Prototype */}
                <Route path="/mobile-app-screens" element={<Suspense fallback={<LoadingFallback />}><MobileAppScreens /></Suspense>} />
                
                {/* Public Pages */}
                <Route path="/contact" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ContactPage /></PublicPageLayout></Suspense>} />
                <Route path="/rewards" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><RewardsPage /></PublicPageLayout></Suspense>} />
                <Route path="/setup-guide" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><SetupGuidePage /></PublicPageLayout></Suspense>} />
                <Route path="/about" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><AboutPage /></PublicPageLayout></Suspense>} />
                <Route path="/how-it-works" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><HowItWorksPage /></PublicPageLayout></Suspense>} />
                <Route path="/for-patients" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ForPatientsPage /></PublicPageLayout></Suspense>} />
                <Route path="/for-providers" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ForHealthcareProvidersPage /></PublicPageLayout></Suspense>} />
                <Route path="/for-pharmacists" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ForPharmacistsPage /></PublicPageLayout></Suspense>} />
                <Route path="/teleconsultations" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><TeleconsultationsPage /></PublicPageLayout></Suspense>} />
                <Route path="/prescriptions" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><PrescriptionManagementPage /></PublicPageLayout></Suspense>} />
                <Route path="/delivery" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><MedicationDeliveryPage /></PublicPageLayout></Suspense>} />
                <Route path="/chronic-care" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ChronicCareManagementPage /></PublicPageLayout></Suspense>} />
                <Route path="/for-organizations" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ForHealthOrganizationsPage /></PublicPageLayout></Suspense>} />
                <Route path="/become-partner" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><BecomeAPartnerPage /></PublicPageLayout></Suspense>} />
                <Route path="/become-partner/apply" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><PartnerApplicationFormPage /></PublicPageLayout></Suspense>} />
                <Route path="/developers" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/getting-started" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/authentication" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/supplier-api" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/supplier-api/catalog-import" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/supplier-api/marketplace-publishing" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/supplier-api/api-keys" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/supplier-api/errors" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/changelog" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/sandbox" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/developers/webhooks" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<DeveloperDocsPage />} transition={DevelopersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/providers/supplier-portal" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><SupplierPortalEntryPage /></PublicPageLayout></Suspense>} />
                <Route path="/providers/pharmacy-solutions" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><PharmacySolutionsGatewayPage /></PublicPageLayout></Suspense>} />
                <Route path="/providers/clinics-hospitals" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ClinicsHospitalsGatewayPage /></PublicPageLayout></Suspense>} />
                <Route path="/providers/partner-program" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><PartnerProgramGatewayPage /></PublicPageLayout></Suspense>} />
                <Route path="/why-we-care" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><WhyWeCarePage /></PublicPageLayout></Suspense>} />
                <Route path="/why-mediloop" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><WhyMedloopPage /></PublicPageLayout></Suspense>} />
                <Route path="/about-us" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><AboutUsPage /></PublicPageLayout></Suspense>} />
                <Route path="/careers" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<CareersPage />} transition={CareersTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/culture" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><CulturePage /></PublicPageLayout></Suspense>} />
                <Route path="/blog" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><BlogPage /></PublicPageLayout></Suspense>} />
                <Route path="/blog/:slug" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ArticlePage /></PublicPageLayout></Suspense>} />
                <Route path="/jobs/:id" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<JobDetailsPage />} transition={JobDetailsTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/jobs/:id/apply" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<JobApplicationPage />} transition={JobApplicationTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/safety" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><SafetyPage /></PublicPageLayout></Suspense>} />
                <Route path="/guidelines" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><GuidelinesPage /></PublicPageLayout></Suspense>} />
                <Route path="/help" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><HelpCenterPage /></PublicPageLayout></Suspense>} />
                <Route path="/help/:slug" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><HelpArticlePage /></PublicPageLayout></Suspense>} />
                <Route path="/products" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegacyOrTransitionPage legacy={<ProductsPage />} transition={MarketplaceTransitionPage} /></PublicPageLayout></Suspense>} />
                <Route path="/products/:id" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><ProductDetailTransitionPage /></PublicPageLayout></Suspense>} />
                <Route path="/my-lists" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><MyListsPage /></PublicPageLayout></Suspense>} />
                <Route path="/my-prescription-orders" element={<Suspense fallback={<LoadingFallback />}><MyPrescriptionOrdersPage /></Suspense>} />
                <Route path="/prescription-orders/:orderId" element={<Suspense fallback={<LoadingFallback />}><PrescriptionOrderDetailPage /></Suspense>} />
                <Route path="/press" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><PressPage /></PublicPageLayout></Suspense>} />
                <Route path="/press-admin" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><PressAdmin /></PublicPageLayout></Suspense>} />
                <Route path="/privacy" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><PrivacyPolicyPage /></PublicPageLayout></Suspense>} />
                <Route path="/terms" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><TermsOfServicePage /></PublicPageLayout></Suspense>} />
                <Route path="/cookie-settings" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><CookieSettingsPage /></PublicPageLayout></Suspense>} />
                <Route path="/legal-notice" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><LegalNoticePage /></PublicPageLayout></Suspense>} />
                
                {/* Admin Tools */}
                <Route path="/admin/seed-jobs" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><SeedJobsPage /></PublicPageLayout></Suspense>} />
                
                {/* Setup Guide */}
                <Route path="/setup-guide" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><SetupGuidePage /></PublicPageLayout></Suspense>} />
                
                {/* User Dashboard */}
                <Route path="/dashboard" element={<Navigate to="/patient-dashboard" replace />} />
                <Route path="/search" element={<Suspense fallback={<LoadingFallback />}><PublicPageLayout><SearchResults /></PublicPageLayout></Suspense>} />
                <Route path="/patient-dashboard" element={<Suspense fallback={<LoadingFallback />}><PatientDashboard /></Suspense>} />
                
                {/* Candidate Portal */}
                <Route path="/recruitment/login" element={<Suspense fallback={<LoadingFallback />}><RecruitmentLoginPage /></Suspense>} />
                <Route path="/recruitment/dashboard" element={<Suspense fallback={<LoadingFallback />}><RecruitmentDashboard /></Suspense>} />
                <Route path="/recruitment/applications" element={<Suspense fallback={<LoadingFallback />}><MyApplications /></Suspense>} />
                <Route path="/recruitment/interviews" element={<Suspense fallback={<LoadingFallback />}><InterviewSchedule /></Suspense>} />
                <Route path="/recruitment/documents" element={<Suspense fallback={<LoadingFallback />}><CandidateDocuments /></Suspense>} />
                <Route path="/recruitment/messages" element={<Suspense fallback={<LoadingFallback />}><CandidateMessages /></Suspense>} />
                
                {/* HR Portal */}
                <Route path="/hr/login" element={<Suspense fallback={<LoadingFallback />}><HRAuthPage /></Suspense>} />
                <Route path="/hr/register" element={<Suspense fallback={<LoadingFallback />}><HRAuthPage /></Suspense>} />
                <Route path="/hr/auth" element={<Suspense fallback={<LoadingFallback />}><HRAuthPage /></Suspense>} />
                <Route path="/hr/dashboard" element={<Suspense fallback={<LoadingFallback />}><HRDashboard /></Suspense>} />
                <Route path="/hr/jobs" element={<Suspense fallback={<LoadingFallback />}><HRJobs /></Suspense>} />
                <Route path="/hr/jobs-public" element={<Suspense fallback={<LoadingFallback />}><HRJobsPublic /></Suspense>} />
                <Route path="/hr/candidates" element={<Suspense fallback={<LoadingFallback />}><HRCandidates /></Suspense>} />
                <Route path="/hr/interviews" element={<Suspense fallback={<LoadingFallback />}><HRInterviews /></Suspense>} />
                <Route path="/hr/availability" element={<Suspense fallback={<LoadingFallback />}><HRAvailability /></Suspense>} />
                <Route path="/hr/employees" element={<Suspense fallback={<LoadingFallback />}><HREmployees /></Suspense>} />
                <Route path="/hr/organization" element={<Suspense fallback={<LoadingFallback />}><HROrganization /></Suspense>} />
                
                {/* Debug Pages */}
                <Route path="/debug/auth" element={<DebugAuth />} />
                <Route path="/debug/auth-test" element={<AuthTestPage />} />
                <Route path="/debug/database-architecture" element={<DatabaseArchitecturePage />} />
                
                {/* Catch-all */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Router>
          </AuthProvider>
        </ListsProvider>
      </CartProvider>
    </LanguageProvider>
  );
}