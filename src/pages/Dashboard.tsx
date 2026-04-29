
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";
import {
  getPreferredDashboardMode,
  setPreferredDashboardMode,
} from "@/utils/dashboard/dashboardMode";

const Dashboard = () => {
  const { isAuthenticated, isLoading, userRole, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    data: dashAccess,
    isLoading: dashAccessLoading,
    isError: dashAccessError,
  } = useDashboardAccess(isAuthenticated);
  const patientModeParam = searchParams.get("mode") === "patient";
  const isPatientDashboardView = userRole === "patient" || patientModeParam;

  const togglePatientDashboardMode = () => {
    const next = new URLSearchParams(searchParams);
    const nextMode = patientModeParam ? "role" : "patient";
    if (patientModeParam) {
      next.delete("mode");
    } else {
      next.set("mode", "patient");
      if (!next.get("view")) {
        next.set("view", "home");
      }
    }
    setPreferredDashboardMode(userRole, nextMode);
    setSearchParams(next, { replace: true });
  };

  const hasInitializedRef = useRef(false);
  const redirectedRef = useRef(false);
  
  // Activity drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(true);
  const [activeDrawerTab, setActiveDrawerTab] = useState<string>("home");
  const { activeContext } = useWorkspaceContext();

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
  }, [isAuthenticated, navigate, isLoading, userRole, profile]);

  useEffect(() => {
    if (isLoading || !isAuthenticated || dashAccessLoading) return;
    if (dashAccessError || !dashAccess || !dashAccess.has_dashboard) {
      navigate("/unauthorized", { replace: true });
    }
  }, [
    isLoading,
    isAuthenticated,
    dashAccessLoading,
    dashAccessError,
    dashAccess,
    navigate,
  ]);

  useEffect(() => {
    if (isLoading || !isAuthenticated || dashAccessLoading) return;
    if (!dashAccess?.has_dashboard) return;
    const target = redirectTargetFromUnifiedDashboard(
      location.pathname,
      dashAccess.dashboard_route,
    );
    if (target) navigate(target, { replace: true });
  }, [
    isLoading,
    isAuthenticated,
    dashAccessLoading,
    dashAccess?.has_dashboard,
    dashAccess?.dashboard_route,
    location.pathname,
    navigate,
  ]);

  useEffect(() => {
    if (userRole !== "doctor" && userRole !== "pharmacist") return;
    if (searchParams.get("mode")) return;
    // Pharmacists: do not auto-open patient marketplace from localStorage — it hijacks
    // `section=prescriptions|patients|…` routing. Use the in-dashboard toggle only.
    if (userRole === "pharmacist") return;

    const preferredMode = getPreferredDashboardMode(userRole);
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
    if (userRole !== "doctor") return;
    if (dashboardModeParam === "patient") return;
    // Same tick as patient-mode hydration: URL may not have mode=patient yet.
    if (getPreferredDashboardMode("doctor") === "patient") return;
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
    navigate,
  ]);
  
  // Force recalculation of chart dimensions when drawer state changes
  useEffect(() => {
    window.dispatchEvent(new Event('resize'));
  }, [isDrawerOpen]);

  if (isLoading || (isAuthenticated && dashAccessLoading)) {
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
    !dashAccessLoading &&
    (dashAccessError || !dashAccess || !dashAccess.has_dashboard)
  ) {
    return null;
  }

  // Activity drawer component - shared across all layouts
  const ActivityDrawer = () => (
    <>
      <Button
        variant="outline"
        size="icon"
        className="fixed right-0 top-20 z-50"
        onClick={() => setIsDrawerOpen(!isDrawerOpen)}
      >
        {isDrawerOpen ? <SidebarClose className="h-4 w-4" /> : <SidebarOpen className="h-4 w-4" />}
      </Button>

      <div 
        className={`fixed inset-y-0 right-0 mt-16 w-[300px] border-l bg-white shadow-md transition-transform duration-300 z-40 overflow-hidden ${isDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="p-4 h-full overflow-y-auto">
          <Tabs 
            defaultValue="home" 
            className="w-full" 
            value={activeDrawerTab}
            onValueChange={setActiveDrawerTab}
          >
            <TabsList className="grid grid-cols-2 mb-4">
              <TabsTrigger value="home">Home</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
            </TabsList>
            
            <TabsContent value="home" className="mt-0">
              <Advertisements />
            </TabsContent>
            
            <TabsContent value="activity" className="mt-0">
              <ActivityFeed />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </>
  );
  
  // Content with right drawer wrapper
  const WithRightDrawer = ({ children }: { children: React.ReactNode }) => (
    <div className="flex flex-1 overflow-hidden relative">
      <main className={`flex-1 p-4 md:p-6 overflow-auto hover-scroll main-content-scroll transition-all duration-300 ${isDrawerOpen ? 'mr-[300px]' : 'mr-0'}`}>
        {isAuthenticated && userRole && userRole !== "patient" && (
          <div className="mb-3 flex items-center gap-2">
            <Badge variant={isPatientDashboardView ? "default" : "outline"}>
              {isPatientDashboardView ? "Patient Dashboard View" : "Role Dashboard View"}
            </Badge>
            <Button size="sm" variant="outline" onClick={togglePatientDashboardMode}>
              {isPatientDashboardView ? "Back to role dashboard" : "Open patient dashboard"}
            </Button>
            {import.meta.env.DEV && activeContext && (
              <span className="text-xs text-muted-foreground">
                ctx: {activeContext.membershipId.slice(0, 8)} /{" "}
                {activeContext.tenantId.slice(0, 8)}
              </span>
            )}
          </div>
        )}
        <ScrollArea className="h-full w-full">
          {children}
        </ScrollArea>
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
            <PatientLayout>
              <WithRightDrawer>
                <DashboardRouter userRole={userRole} forcePatientView={isPatientDashboardView} />
              </WithRightDrawer>
            </PatientLayout>
          </CartProvider>
        </RequireRoleGuard>
      );
    } 
    // Use DoctorLayout for doctor role
    else if (userRole === "doctor") {
      return (
        <RequireRoleGuard allowedRoles={["doctor", "superadmin"]}>
          <CartProvider>
            <DoctorLayout>
              <WithRightDrawer>
                <DashboardRouter userRole={userRole} forcePatientView={isPatientDashboardView} />
              </WithRightDrawer>
            </DoctorLayout>
          </CartProvider>
        </RequireRoleGuard>
      );
    } 
    // For other roles (pharmacist, superadmin), use the UnifiedLayoutTemplate
    else {
      return (
        <RequireRoleGuard allowedRoles={["patient", "doctor", "pharmacist", "superadmin"]}>
          <CartProvider>
            <UnifiedLayoutTemplate>
              <WithRightDrawer>
                <DashboardRouter userRole={userRole} forcePatientView={isPatientDashboardView} />
              </WithRightDrawer>
            </UnifiedLayoutTemplate>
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
