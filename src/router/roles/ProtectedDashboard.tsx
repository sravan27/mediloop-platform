
import Dashboard from '@/pages/Dashboard';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/auth/useAuth';
import { useDashboardAccess } from '@/hooks/auth/useDashboardAccess';
import { redirectTargetFromUnifiedDashboard } from '@/utils/auth/dashboardAccess';

const ProtectedDashboard = () => {
  const { isLoading, isAuthenticated } = useAuth();
  const location = useLocation();
  const {
    data: access,
    isLoading: accessLoading,
    isError: accessError,
  } = useDashboardAccess(isAuthenticated);

  const awaitingAccess =
    isAuthenticated &&
    !accessError &&
    (accessLoading || access === undefined);

  if (isLoading || awaitingAccess) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-background">
        <div className="flex flex-col items-center space-y-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
          <p className="text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (accessError || !access) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (!access.has_dashboard) {
    return <Navigate to="/unauthorized" replace />;
  }

  const roleHome = redirectTargetFromUnifiedDashboard(
    location.pathname,
    access.dashboard_route,
  );
  if (roleHome) {
    return <Navigate to={roleHome} replace />;
  }

  return <Dashboard />;
};

export default ProtectedDashboard;
