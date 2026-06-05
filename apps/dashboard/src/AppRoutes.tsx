import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import FindDoctor from "@/pages/FindDoctor";
import PharmacyFinderPage from "@/pages/PharmacyFinderPage";
import PatientFindPharmacyPage from "@/pages/pharmacy/PatientFindPharmacyPage";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import AuthSystemRouter from "./auth-v2/components/AuthSystemRouter";
import Profile from "./pages/Profile";
// import Pharmacies from './pages/Pharmacies';
// import PharmacyDetailsPage from './pages/PharmacyDetailsPage';
// import Doctors from './pages/Doctors';
// import DoctorDetailsPage from './pages/DoctorDetailsPage';
// import Contact from './pages/Contact';
// import About from './pages/About';
// import Terms from './pages/Terms';
// import Privacy from './pages/Privacy';
import NotFound from "./pages/NotFound";
import UnauthorizedPage from "./pages/UnauthorizedPage";
import Dashboard from "./pages/Dashboard";
import AuthenticatedTeleconsultationShellLayout from "@/components/layout/AuthenticatedTeleconsultationShellLayout";
import TeleconsultationWorkspacePage from "@/pages/TeleconsultationWorkspacePage";
import Settings from "./pages/Settings";
// import Logout from './pages/Logout';
// import Pricing from './pages/Pricing';
// import CheckoutSuccess from './pages/CheckoutSuccess';
// import CheckoutCancel from './pages/CheckoutCancel';
// import MedicationRequest from './pages/MedicationRequest';
import BecomePartner from "./pages/BecomePartner";
// import Loyalty from './pages/Loyalty';
import ResetPassword from "./pages/ResetPassword";
// import MagicLink from './pages/MagicLink';
import DatabaseTest from "@/pages/DatabaseTest";
import DenoBackendManagement from "@/pages/DenoBackendManagement";
import AdminSettings from "@/pages/AdminSettings";
import SuperAdminDashboard from "@/pages/superadmin/SuperAdminDashboard";
import TenantManagement from "@/pages/superadmin/TenantManagement";
import LegacyClinicalReviewPage from "@/pages/superadmin/LegacyClinicalReviewPage";
import RotationQueuePage from "@/pages/superadmin/RotationQueuePage";
import MedicationImportsPage from "@/pages/superadmin/MedicationImportsPage";
import MedicationImportDetailPage from "@/pages/superadmin/MedicationImportDetailPage";
import SuperAdminProfilePage from "@/pages/superadmin/SuperAdminProfilePage";
import SuperAdminSettingsPage from "@/pages/superadmin/SuperAdminSettingsPage";
import SuperAdminNotificationsPage from "@/pages/superadmin/SuperAdminNotificationsPage";
import SuperAdminBillingPage from "@/pages/superadmin/SuperAdminBillingPage";
import SupplierApplicationsPage from "@/pages/superadmin/SupplierApplicationsPage";
import SupplierApplicationDetailPage from "@/pages/superadmin/SupplierApplicationDetailPage";
import ProtectedDoctorDashboard from "@/router/roles/ProtectedDoctorDashboard";
import DoctorDashboardPage from "@/pages/doctor-dashboard";
import ProtectedDoctorProfilePage from "@/router/roles/ProtectedDoctorProfilePage";
import ProtectedPharmacyDashboard from "@/router/roles/ProtectedPharmacyDashboard";
import ProtectedPharmacyProfilePage from "@/router/roles/ProtectedPharmacyProfilePage";
import ProtectedReferral from "@/router/roles/ProtectedReferral";
import ProtectedBillingDetails from "@/router/roles/ProtectedBillingDetails";
import ProtectedUpgradePage from "@/router/roles/ProtectedUpgradePage";
import Account from "@/pages/Account";
import AcceptInvite from "@/pages/AcceptInvite";
import PrescriptionAttestPage from "@/pages/PrescriptionAttestPage";
import VerifyEmailSystemRouter from "@/auth-v2/components/VerifyEmailSystemRouter";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import RequireRoleGuard from "@/components/auth/RequireRoleGuard";
import {
  LegacyCreatePrescriptionRedirect,
  LegacyEditPrescriptionRedirect,
} from "@/components/routing/LegacyPrescriptionRedirects";
import PrescriptionDetail from "@/pages/PrescriptionDetail";
import PrescriptionsListPage from "@/pages/prescriptions/PrescriptionsListPage";
import PrescriptionNewPage from "@/pages/prescriptions/PrescriptionNewPage";
import PrescriptionDraftEditPage from "@/pages/prescriptions/PrescriptionDraftEditPage";
import RecurringPlansListPage from "@/pages/recurring/RecurringPlansListPage";
import AdherenceDetailPage from "@/pages/adherence/AdherenceDetailPage";
import DoctorRefillRequestsPage from "@/pages/doctor/DoctorRefillRequestsPage";
import DoctorRefillRequestReviewPage from "@/pages/doctor/DoctorRefillRequestReviewPage";
import PharmacyInboxListPage from "@/pages/pharmacy/PharmacyInboxListPage";
import PharmacyTransferRequestsPage from "@/pages/pharmacy/PharmacyTransferRequestsPage";
import PharmacyInventoryListPage from "@/pages/pharmacy/PharmacyInventoryListPage";
import PharmacyMarketplaceProductsPage from "@/pages/pharmacy/PharmacyMarketplaceProductsPage";
import PharmacyMarketplaceProductDetailPage from "@/pages/pharmacy/PharmacyMarketplaceProductDetailPage";
import PharmacyMedicationCatalogPage from "@/pages/pharmacy/PharmacyMedicationCatalogPage";
import PharmacyMedicationCatalogDetailPage from "@/pages/pharmacy/PharmacyMedicationCatalogDetailPage";
import PharmacyReorderProposalsPage from "@/pages/pharmacy/PharmacyReorderProposalsPage";
import PharmacySupplierOrdersPage from "@/pages/pharmacy/PharmacySupplierOrdersPage";
import FindSuppliersPage from "@/pages/pharmacy/FindSuppliers";
import PharmacySupplierCatalogPage from "@/pages/pharmacy/PharmacySupplierCatalogPage";
import SupplierLayout from "@/layouts/SupplierLayout";
import PharmacyOperationalShellLayout from "@/layouts/PharmacyOperationalShellLayout";
import ProfessionalWorkspaceShellLayout from "@/layouts/ProfessionalWorkspaceShellLayout";
import SupplierOrdersPage from "@/pages/supplier/SupplierOrdersPage";
import SupplierOrderDetailPage from "@/pages/supplier/SupplierOrderDetailPage";
import SupplierProductsPage from "@/pages/supplier/SupplierProductsPage";
import SupplierProductDetailPage from "@/pages/supplier/SupplierProductDetailPage";
import SupplierProductNewPage from "@/pages/supplier/SupplierProductNewPage";
import SupplierCatalogImportPage from "@/pages/supplier/SupplierCatalogImportPage";
import SupplierApiKeysPage from "@/pages/supplier/SupplierApiKeysPage";
import ProfessionalPayoutSetupPage from "@/pages/shared/ProfessionalPayoutSetupPage";
import SupplierMarketplacePage from "@/pages/supplier/SupplierMarketplacePage";
import SupplierMarketplaceAnalyticsPage from "@/pages/supplier/SupplierMarketplaceAnalyticsPage";
import SupplierMarketplaceAdvertisingPage from "@/pages/supplier/SupplierMarketplaceAdvertisingPage";
import SupplierAccessDeniedPage from "@/pages/supplier/SupplierAccessDeniedPage";
import {
  DELIVERY_PORTAL_ROLES,
  SUPPLIER_PORTAL_ROLES,
} from "@/utils/auth/professionalRoles";
import DeliveryOperationalShellLayout from "@/layouts/DeliveryOperationalShellLayout";
import SuperAdminShellLayout from "@/layouts/SuperAdminShellLayout";
import DeliveryOrdersListPage from "@/pages/delivery/DeliveryOrdersListPage";
import DeliveryOrderDetailPage from "@/pages/delivery/DeliveryOrderDetailPage";
import DeliveryDriversPage from "@/pages/delivery/DeliveryDriversPage";
import PharmacyPreparationPage from "@/pages/pharmacy/PharmacyPreparationPage";
import PackageTimelinePage from "@/pages/pharmacy/PackageTimelinePage";
import CreatePackagePage from "@/pages/pharmacy/CreatePackagePage";
import DeliveryScanPage from "@/pages/delivery/DeliveryScanPage";
import OrderStatusPage from "@/pages/orders/OrderStatusPage";
import PatientDeliveryTrackingPage from "@/pages/patient/PatientDeliveryTrackingPage";
import PatientLayout from "@/components/layout/PatientLayout";
import PatientElectronicPrescriptionDetailPage from "@/pages/patient/prescriptions/PatientElectronicPrescriptionDetailPage";
import PatientDetail from "@/pages/pharmacy/PatientDetail";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  DASHBOARD_SHELL_ROLES,
  isDoctorLikeRole,
  isPharmacistLikeRole,
  PRESCRIBER_PORTAL_ROLES,
} from "@/utils/auth/professionalRoles";

const RootRedirect = () => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />;
};

const NotificationsDashboardRedirect = () => {
  const { userRole, isLoading, isPharmacist } = useAuth();

  if (isLoading) return null;
  if (isDoctorLikeRole(userRole)) {
    return <Navigate to="/dashboard?section=notifications" replace />;
  }
  if (isPharmacistLikeRole(userRole) || isPharmacist) {
    return <Navigate to="/dashboard?view=pharmacy&section=notifications" replace />;
  }
  return <Navigate to="/dashboard?view=notifications" replace />;
};

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/products" element={<Products />} />
      <Route path="/accept-invite" element={<AcceptInvite />} />
      <Route path="/prescription-attest" element={<PrescriptionAttestPage />} />
      <Route path="/products/:id" element={<ProductDetail />} />
      <Route path="/login" element={<AuthSystemRouter type="login" />} />
      <Route path="/signup" element={<AuthSystemRouter type="signup" />} />
      <Route path="/verify-email" element={<VerifyEmailSystemRouter />} />
      <Route path="/profile" element={<Profile />} />
      {/* <Route path="/pharmacies" element={<Pharmacies />} /> */}
      {/* <Route path="/pharmacies/:id" element={<PharmacyDetailsPage />} /> */}
      <Route path="/find-doctor" element={<FindDoctor />} />
      <Route path="/doctors" element={<Navigate to="/find-doctor" replace />} />
      <Route path="/search-pharmacy" element={<PharmacyFinderPage />} />
      <Route path="/find-pharmacy" element={<Navigate to="/search-pharmacy" replace />} />
      {/* <Route path="/doctors/:id" element={<DoctorDetailsPage />} /> */}
      {/* <Route path="/contact" element={<Contact />} /> */}
      {/* <Route path="/about" element={<About />} /> */}
      {/* <Route path="/terms" element={<Terms />} /> */}
      {/* <Route path="/privacy" element={<Privacy />} /> */}
      <Route
        element={
          <ProtectedRoute allowedRoles={[...DASHBOARD_SHELL_ROLES]}>
            <AuthenticatedTeleconsultationShellLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route
          path="/my-prescriptions/:id"
          element={
            <ProtectedRoute allowedRoles={["patient", "superadmin"]}>
              <PatientLayout>
                <div className="container mx-auto max-w-5xl px-4 md:px-6">
                  <PatientElectronicPrescriptionDetailPage />
                </div>
              </PatientLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/deliveries/:deliveryId/tracking"
          element={<PatientDeliveryTrackingPage />}
        />
        <Route
          path="/orders/:orderId/status"
          element={<OrderStatusPage />}
        />
        <Route
          path="/dashboard/find-pharmacy"
          element={
            <RequireRoleGuard allowedRoles={["patient", "superadmin"]}>
              <PatientFindPharmacyPage />
            </RequireRoleGuard>
          }
        />
        <Route
          path="/dashboard/search-pharmacy"
          element={<Navigate to="/dashboard/find-pharmacy" replace />}
        />
        <Route path="/doctor/doctor-dashboard" element={<DoctorDashboardPage />} />
        <Route path="/teleconsultation/workspace/:id" element={<TeleconsultationWorkspacePage />} />
        <Route
          path="/create-prescription"
          element={
            <ProtectedRoute
              allowedRoles={[
                "doctor",
                "cabinet_owner",
                "doctor_owner",
                "veterinarian",
                "dentist",
                "midwife",
                "superadmin",
              ]}
            >
              <LegacyCreatePrescriptionRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="/edit-prescription/:id"
          element={
            <ProtectedRoute
              allowedRoles={[
                "doctor",
                "cabinet_owner",
                "doctor_owner",
                "veterinarian",
                "dentist",
                "midwife",
                "superadmin",
              ]}
            >
              <LegacyEditPrescriptionRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          element={
            <ProtectedRoute allowedRoles={[...PRESCRIBER_PORTAL_ROLES]}>
              <ProfessionalWorkspaceShellLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/prescriptions" element={<PrescriptionsListPage />} />
          <Route path="/prescriptions/new" element={<PrescriptionNewPage />} />
          <Route
            path="/prescriptions/:id/edit"
            element={<PrescriptionDraftEditPage />}
          />
          <Route path="/prescriptions/:id" element={<PrescriptionDetail />} />
          <Route
            path="/recurring-prescriptions"
            element={<RecurringPlansListPage />}
          />
          <Route path="/adherence/:planId" element={<AdherenceDetailPage />} />
          <Route
            path="/doctor/refill-requests"
            element={<DoctorRefillRequestsPage />}
          />
          <Route
            path="/doctor/refill-requests/:requestId"
            element={<DoctorRefillRequestReviewPage />}
          />
        </Route>
        <Route
          element={
            <ProtectedRoute
              allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
            >
              <PharmacyOperationalShellLayout />
            </ProtectedRoute>
          }
        >
          <Route
            path="/pharmacy/medication-catalog"
            element={<PharmacyMedicationCatalogPage />}
          />
          <Route
            path="/pharmacy/medication-catalog/:medicationCatalogId"
            element={<PharmacyMedicationCatalogDetailPage />}
          />
          <Route
            path="/pharmacy/inventory"
            element={<PharmacyInventoryListPage />}
          />
          <Route
            path="/pharmacy/marketplace"
            element={<PharmacyMarketplaceProductsPage />}
          />
          <Route
            path="/pharmacy/marketplace/listings"
            element={<PharmacyMarketplaceProductsPage />}
          />
          <Route
            path="/pharmacy/marketplace-products"
            element={<PharmacyMarketplaceProductsPage />}
          />
          <Route
            path="/pharmacy/marketplace-products/:stockItemId"
            element={<PharmacyMarketplaceProductDetailPage />}
          />
          <Route
            path="/pharmacy/reorder-proposals"
            element={<PharmacyReorderProposalsPage />}
          />
          <Route
            path="/pharmacy/supplier-orders"
            element={<PharmacySupplierOrdersPage />}
          />
          <Route
            path="/pharmacy/find-suppliers"
            element={<FindSuppliersPage />}
          />
          <Route
            path="/pharmacy/supplier-catalog/:supplierId"
            element={<PharmacySupplierCatalogPage />}
          />
          <Route
            path="/pharmacy/supplier-catalog"
            element={<Navigate to="/pharmacy/find-suppliers" replace />}
          />
          <Route
            path="/suppliers/discover"
            element={<Navigate to="/pharmacy/find-suppliers" replace />}
          />
          <Route
            path="/pharmacy/prescriptions"
            element={<PharmacyInboxListPage />}
          />
          <Route
            path="/pharmacy/prescriptions/:inboxId/preparation"
            element={<PharmacyPreparationPage />}
          />
          <Route
            path="/pharmacy/transfer-requests"
            element={<PharmacyTransferRequestsPage />}
          />
          <Route
            path="/pharmacy/packages/:packageId"
            element={<PackageTimelinePage />}
          />
          <Route
            path="/pharmacy/orders/:orderId/package"
            element={<CreatePackagePage />}
          />
        </Route>
        <Route
          element={
            <ProtectedRoute allowedRoles={[...DELIVERY_PORTAL_ROLES, "superadmin"]}>
              <DeliveryOperationalShellLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/delivery/orders" element={<DeliveryOrdersListPage />} />
          <Route
            path="/delivery/orders/:deliveryId"
            element={<DeliveryOrderDetailPage />}
          />
          <Route path="/delivery/drivers" element={<DeliveryDriversPage />} />
          <Route path="/delivery/scan" element={<DeliveryScanPage />} />
          <Route
            path="/delivery/settings/payout-setup"
            element={<ProfessionalPayoutSetupPage />}
          />
        </Route>
      </Route>
      {/* External carrier scan (no Mediloop login) — provider API key only */}
      <Route path="/delivery/provider-scan" element={<DeliveryScanPage />} />
      <Route
        path="/supplier/access-denied"
        element={
          <ProtectedRoute>
            <SupplierAccessDeniedPage />
          </ProtectedRoute>
        }
      />
      {/* Supplier B2B portal — Track A P3 (separate layout, supplier roles only). */}
      <Route
        element={
          <ProtectedRoute allowedRoles={[...SUPPLIER_PORTAL_ROLES]}>
            <SupplierLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/supplier/orders" element={<SupplierOrdersPage />} />
        <Route
          path="/supplier/orders/:orderId"
          element={<SupplierOrderDetailPage />}
        />
        <Route path="/supplier/products" element={<SupplierProductsPage />} />
        <Route path="/supplier/products/new" element={<SupplierProductNewPage />} />
        <Route
          path="/supplier/products/:productId"
          element={<SupplierProductDetailPage />}
        />
        <Route path="/supplier/catalog" element={<SupplierProductsPage />} />
        <Route path="/supplier/catalog/new" element={<SupplierProductNewPage />} />
        <Route
          path="/supplier/catalog/:productId"
          element={<SupplierProductDetailPage />}
        />
        <Route
          path="/supplier/catalog/import"
          element={<SupplierCatalogImportPage />}
        />
        <Route path="/supplier/marketplace" element={<SupplierMarketplacePage />} />
        <Route
          path="/supplier/marketplace/listings"
          element={<SupplierMarketplacePage />}
        />
        <Route
          path="/supplier/marketplace/analytics"
          element={<SupplierMarketplaceAnalyticsPage />}
        />
        <Route
          path="/supplier/marketplace/advertising"
          element={<SupplierMarketplaceAdvertisingPage />}
        />
        <Route
          path="/supplier/settings/api-keys"
          element={<SupplierApiKeysPage />}
        />
        <Route
          path="/supplier/settings/payout-setup"
          element={<ProfessionalPayoutSetupPage />}
        />
        <Route
          path="/supplier/integrations/api-keys"
          element={<SupplierApiKeysPage />}
        />
      </Route>
      {/* Friendly paths → unified dashboard (role-specific sections resolved in DashboardRouter) */}
      <Route
        path="/patients"
        element={<Navigate to="/dashboard?section=patients" replace />}
      />
      <Route
        path="/my-prescriptions"
        element={<Navigate to="/dashboard?view=prescriptions" replace />}
      />
      <Route path="/settings" element={<Settings />} />
      {/* <Route path="/logout" element={<Logout />} /> */}
      {/* <Route path="/pricing" element={<Pricing />} /> */}
      {/* <Route path="/checkout/success" element={<CheckoutSuccess />} /> */}
      {/* <Route path="/checkout/cancel" element={<CheckoutCancel />} /> */}
      {/* <Route path="/medication-request" element={<MedicationRequest />} /> */}
      <Route path="/become-partner" element={<BecomePartner />} />
      {/* <Route path="/loyalty" element={<Loyalty />} /> */}
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/reset-password/new" element={<ResetPassword />} />
      {/* <Route path="/magic-link" element={<MagicLink />} /> */}

      {/* Test route for database connectivity */}
      <Route path="/database-test" element={<DatabaseTest />} />

      {/* Doctor Routes */}
      <Route path="/doctor/dashboard" element={<ProtectedDoctorDashboard />} />
      <Route path="/doctor/profile" element={<ProtectedDoctorProfilePage />} />
      <Route path="/pharmacy/dashboard" element={<ProtectedPharmacyDashboard />} />
      <Route path="/pharmacy/profile" element={<ProtectedPharmacyProfilePage />} />
      <Route
        path="/pharmacy/patients/:id"
        element={
          <ProtectedRoute
            allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
          >
            <PatientDetail />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pharmacy/patients"
        element={
          <Navigate to="/dashboard?view=pharmacy&section=patients" replace />
        }
      />
      {/* Frontend PR 2 — `/pharmacy/prescriptions` now mounts the
          pharmacy inbox list directly inside the authenticated shell.
          The legacy redirect to `/dashboard?view=pharmacy&...` is
          retired so the new page owns the URL. */}
      {/* Additional Routes */}
      <Route
        path="/notifications"
        element={
          <ProtectedRoute allowedRoles={[...DASHBOARD_SHELL_ROLES]}>
            <NotificationsDashboardRedirect />
          </ProtectedRoute>
        }
      />
      <Route path="/referral" element={<ProtectedReferral />} />
      <Route path="/account" element={<Account />} />
      <Route path="/billing-details" element={<ProtectedBillingDetails />} />
      <Route path="/upgrade" element={<ProtectedUpgradePage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Intentionally pharmacist-only: visit as doctor → RequireRoleGuard → /unauthorized (RBAC denial demo). */}
      <Route
        path="/dev/access-denied-demo"
        element={
          <ProtectedRoute allowedRoles={[...DASHBOARD_SHELL_ROLES]}>
            <RequireRoleGuard allowedRoles={["pharmacist", "pharmacy_owner"]}>
              <div className="p-8 text-sm text-muted-foreground">Pharmacist-only placeholder.</div>
            </RequireRoleGuard>
          </ProtectedRoute>
        }
      />

      {/* Superadmin portal — unified dashboard shell (sidebar, header, right panel) */}
      <Route
        element={
          <ProtectedRoute allowedRoles={["superadmin"]}>
            <SuperAdminShellLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/superadmin"
          element={<Navigate to="/superadmin/dashboard" replace />}
        />
        <Route path="/superadmin/dashboard" element={<SuperAdminDashboard />} />
        <Route path="/superadmin/profile" element={<SuperAdminProfilePage />} />
        <Route path="/superadmin/settings" element={<SuperAdminSettingsPage />} />
        <Route
          path="/superadmin/notifications"
          element={<SuperAdminNotificationsPage />}
        />
        <Route path="/superadmin/billing" element={<SuperAdminBillingPage />} />
        <Route
          path="/superadmin/supplier-applications"
          element={<SupplierApplicationsPage />}
        />
        <Route
          path="/superadmin/supplier-applications/:id"
          element={<SupplierApplicationDetailPage />}
        />
        <Route path="/superadmin/tenants" element={<TenantManagement />} />
        <Route
          path="/superadmin/legacy-clinical"
          element={<LegacyClinicalReviewPage />}
        />
        <Route path="/superadmin/rotation-queue" element={<RotationQueuePage />} />
        <Route
          path="/superadmin/medication-imports"
          element={<MedicationImportsPage />}
        />
        <Route
          path="/superadmin/medication-imports/:batchId"
          element={<MedicationImportDetailPage />}
        />
        <Route path="/admin-settings" element={<AdminSettings />} />
        <Route path="/deno-backend" element={<DenoBackendManagement />} />
      </Route>

      {/* 404 Route - Must be last */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default AppRoutes;
