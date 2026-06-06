
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { useDashboardAccess } from "@/hooks/auth/useDashboardAccess";
import { redirectTargetFromUnifiedDashboard } from "@/utils/auth/dashboardAccess";
import { Loader, SidebarClose, SidebarOpen } from "lucide-react";
import UnifiedLayoutTemplate from "@/components/layout/UnifiedLayoutTemplate";
import { ScrollArea } from "@/components/ui/scroll-area";
import DashboardRouter from "@/components/dashboard/DashboardRouter";
import RequireRoleGuard from "@/components/auth/RequireRoleGuard";
import { CartProvider } from "@/contexts/CartContext";
import DoctorLayout from "@/components/layout/DoctorLayout";
import PatientLayout from "@/components/layout/PatientLayout";
import { ActivityFeed } from "@/components/activity/ActivityFeed";
import { Advertisements } from "@/components/activity/Advertisements";
import PatientNextAppointmentPanel from "@/components/payments/PatientNextAppointmentPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  getPreferredDashboardMode,
  setPreferredDashboardMode,
} from "@/utils/dashboard/dashboardMode";
import { MessagesAboutProvider } from "@/contexts/MessagesAboutContext";
import MessagesAboutPanel from "@/components/messages/MessagesAboutPanel";
import { cn } from "@/lib/utils";
import { chatAppHeaderIconButtonClass } from "@/lib/chatAppChrome";
import { OPEN_RIGHT_DRAWER_EVENT } from "@/lib/rightDrawerEvents";
import { isMessagesSection } from "@/utils/dashboard/messagesRoute";
import {
  isDoctorLikeRole,
  isPharmacistLikeRole,
} from "@/utils/auth/professionalRoles";

const Dashboard = () => {
  const { isAuthenticated, isLoading, userRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    data: dashAccess,
    isLoading: dashAccessLoading,
    isError: dashAccessError,
  } = useDashboardAccess(isAuthenticated);
  /** Belt-and-suspenders with TanStack Query v5: never treat "no data yet" as authorized. */
  const awaitingDashboardAccess =
    isAuthenticated &&
    !dashAccessError &&
    (dashAccessLoading || dashAccess === undefined);
  const patientModeParam = searchParams.get("mode") === "patient";
  const isPatientDashboardView = userRole === "patient" || patientModeParam;

  const hasInitializedRef = useRef(false);
  const redirectedRef = useRef(false);
  
  // Activity drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(true);
  const [activeDrawerTab, setActiveDrawerTab] = useState<string>("home");

  useEffect(() => {
    const open = () => setIsDrawerOpen(true);
    window.addEventListener(OPEN_RIGHT_DRAWER_EVENT, open);
    return () => window.removeEventListener(OPEN_RIGHT_DRAWER_EVENT, open);
  }, []);

  // Add more detailed logging to help debug
  useEffect(() => {
    // Only perform redirect once and only if needed
    if (!isLoading && !isAuthenticated && !redirectedRef.current) {
      redirectedRef.current = true;
      navigate("/login", { replace: true });
      return; // Early return to prevent further rendering
    }
    
    // Mark as initialized to prevent multiple redirects
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      
    }
  }, [isAuthenticated, navigate, isLoading, userRole]);

  useEffect(() => {
    if (isLoading || !isAuthenticated || awaitingDashboardAccess) return;
    if (dashAccessError || !dashAccess || !dashAccess.has_dashboard) {
      navigate("/unauthorized", { replace: true });
    }
  }, [
    isLoading,
    isAuthenticated,
    awaitingDashboardAccess,
    dashAccessError,
    dashAccess,
    navigate,
  ]);

  useEffect(() => {
    if (isLoading || !isAuthenticated || awaitingDashboardAccess) return;
    if (!dashAccess?.has_dashboard) return;
    const target = redirectTargetFromUnifiedDashboard(
      location.pathname,
      dashAccess.dashboard_route,
    );
    if (target) navigate(target, { replace: true });
  }, [
    isLoading,
    isAuthenticated,
    awaitingDashboardAccess,
    dashAccess?.has_dashboard,
    dashAccess?.dashboard_route,
    location.pathname,
    navigate,
  ]);

  useEffect(() => {
    if (!isDoctorLikeRole(userRole) && !isPharmacistLikeRole(userRole)) return;
    if (searchParams.get("mode")) return;
    // Pharmacists: do not auto-open patient marketplace from localStorage — it hijacks
    // `section=prescriptions|patients|…` routing. Use the in-dashboard toggle only.
    if (isPharmacistLikeRole(userRole)) return;

    const preferredMode = getPreferredDashboardMode(
      isDoctorLikeRole(userRole) ? "doctor" : userRole ?? "",
    );
    if (preferredMode !== "patient") return;

    const next = new URLSearchParams(searchParams);
    next.set("mode", "patient");
    if (!next.get("view")) {
      next.set("view", "home");
    }
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, userRole]);

  const dashboardModeParam = searchParams.get("mode");
  const dashboardSectionParam = searchParams.get("section");

  // Doctors: default /dashboard and /dashboard?section=dashboard still mount the legacy HomeView.
  // Send role-mode doctors to the new doctor home (patient marketplace mode stays on /dashboard).
  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    if (!isDoctorLikeRole(userRole)) return;
    if (dashboardModeParam === "patient") return;
    // Same tick as patient-mode hydration: URL may not have mode=patient yet.
    if (getPreferredDashboardMode("doctor") === "patient") return;
    // Sidebar profile deep links use `view=profile` without `section`; do not bounce to doctor home.
    const viewParam = searchParams.get("view");
    if (viewParam != null && viewParam !== "") {
      return;
    }
    if (
      dashboardSectionParam != null &&
      dashboardSectionParam !== "" &&
      dashboardSectionParam !== "dashboard"
    ) {
      return;
    }
    navigate("/doctor/doctor-dashboard", { replace: true });
  }, [
    isLoading,
    isAuthenticated,
    userRole,
    dashboardModeParam,
    dashboardSectionParam,
    searchParams,
    navigate,
  ]);
  
  // Force recalculation of chart dimensions when drawer state changes
  useEffect(() => {
    window.dispatchEvent(new Event('resize'));
  }, [isDrawerOpen]);

  if (isLoading || awaitingDashboardAccess) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-background">
        <div className="flex flex-col items-center space-y-4">
          <Loader className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  // Check authentication again for safety
  if (!isAuthenticated && !isLoading) {
    return null;
  }

  if (
    isAuthenticated &&
    !awaitingDashboardAccess &&
    (dashAccessError || !dashAccess || !dashAccess.has_dashboard)
  ) {
    return null;
  }

  const messagesDrawer = isMessagesSection(searchParams);

  // Activity drawer component - shared across patient/doctor layouts (Messages → About in drawer)
  const ActivityDrawer = () => (
    <>
      <Button
        variant="outline"
        size="icon"
        className={cn(
          chatAppHeaderIconButtonClass,
          "fixed right-0 top-20 z-50 hover:bg-muted/50",
        )}
        onClick={() => setIsDrawerOpen(!isDrawerOpen)}
      >
        {isDrawerOpen ? <SidebarClose className="h-4 w-4" /> : <SidebarOpen className="h-4 w-4" />}
      </Button>

      <div 
        className={`fixed inset-y-0 right-0 mt-16 w-[360px] xl:w-[380px] border-l bg-white shadow-md transition-transform duration-300 z-40 overflow-hidden ${isDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="p-4 h-full overflow-y-auto">
          {messagesDrawer ? (
            <MessagesAboutPanel />
          ) : (
            <Tabs 
              defaultValue="home" 
              className="w-full" 
              value={activeDrawerTab}
              onValueChange={setActiveDrawerTab}
            >
              <TabsList className="grid grid-cols-2 mb-4">
                <TabsTrigger value="home">
                  {userRole === "patient" || patientModeParam ? "Up next" : "Home"}
                </TabsTrigger>
                <TabsTrigger value="activity">Activity</TabsTrigger>
              </TabsList>
              
              <TabsContent value="home" className="mt-0">
                {userRole === "patient" || patientModeParam ? (
                  <PatientNextAppointmentPanel />
                ) : (
                  <Advertisements />
                )}
              </TabsContent>
              
              <TabsContent value="activity" className="mt-0">
                <ActivityFeed />
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </>
  );
  
  // Content with right drawer wrapper (messages: fill below header; no outer scroll — chat has its own)
  const WithRightDrawer = ({ children }: { children: React.ReactNode }) => (
    <div className="flex min-h-0 flex-1 overflow-hidden relative">
      <main
        className={cn(
          "flex-1 min-h-0 transition-all duration-300 hover-scroll main-content-scroll",
          isDrawerOpen ? "mr-[360px] xl:mr-[380px]" : "mr-0",
          messagesDrawer
            ? "flex flex-col overflow-hidden overflow-x-hidden py-0"
            : "overflow-auto py-4 md:py-6 px-4 md:px-0",
        )}
      >
        {messagesDrawer ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
        ) : (
          <ScrollArea className="h-full w-full">
            {children}
          </ScrollArea>
        )}
      </main>
      <ActivityDrawer />
    </div>
  );

  if (isAuthenticated && userRole) {
    // Always use PatientLayout for patient role
    if (userRole === "patient") {
      return (
        <RequireRoleGuard allowedRoles={["patient", "superadmin"]}>
          <CartProvider>
            <MessagesAboutProvider>
              <PatientLayout>
                <WithRightDrawer>
                  <DashboardRouter userRole={userRole} forcePatientView={isPatientDashboardView} />
                </WithRightDrawer>
              </PatientLayout>
            </MessagesAboutProvider>
          </CartProvider>
        </RequireRoleGuard>
      );
    } 
    // Doctor cabinet (doctor, cabinet_owner, …)
    else if (isDoctorLikeRole(userRole)) {
      return (
        <RequireRoleGuard
          allowedRoles={[
            "doctor",
            "cabinet_owner",
            "doctor_owner",
            "superadmin",
          ]}
        >
          <CartProvider>
            <MessagesAboutProvider>
              <DoctorLayout>
                <WithRightDrawer>
                  <DashboardRouter userRole={userRole} forcePatientView={isPatientDashboardView} />
                </WithRightDrawer>
              </DoctorLayout>
            </MessagesAboutProvider>
          </CartProvider>
        </RequireRoleGuard>
      );
    } 
    else if (userRole === "superadmin") {
      return <Navigate to="/superadmin/dashboard" replace />;
    }
    // Pharmacist / pharmacy owner — unified layout
    else {
      return (
        <RequireRoleGuard
          allowedRoles={[
            "patient",
            "doctor",
            "cabinet_owner",
            "doctor_owner",
            "pharmacist",
            "pharmacy_owner",
          ]}
        >
          <CartProvider>
            <MessagesAboutProvider>
              <UnifiedLayoutTemplate>
                <DashboardRouter userRole={userRole} forcePatientView={isPatientDashboardView} />
              </UnifiedLayoutTemplate>
            </MessagesAboutProvider>
          </CartProvider>
        </RequireRoleGuard>
      );
    }
  }

  // Fallback loading state (should rarely hit this)
  return (
    <div className="h-screen w-full flex items-center justify-center bg-background">
      <div className="flex flex-col items-center space-y-4">
        <Loader className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Preparing your dashboard...</p>
      </div>
    </div>
  );
};

export default Dashboard;
