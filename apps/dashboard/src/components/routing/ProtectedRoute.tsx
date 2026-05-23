
import { useAuth } from "@/hooks/auth/useAuth";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";
import { Navigate, useLocation } from "react-router-dom";
import { buildLoginPathWithReturnTo } from "@/lib/auth/resolvePostLoginPath";
import { ReactNode } from "react";
import { Loader } from "lucide-react";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";
import UnauthorizedPage from "@/pages/UnauthorizedPage";
import {
  roleIsAllowed,
  roleIsAllowedViaMemberships,
} from "@/utils/auth/roleGuards";

interface ProtectedRouteProps {
  allowedRoles: string[]; // e.g. ["doctor", "pharmacist"]
  children: ReactNode;
  showUnauthorizedPage?: boolean;
}

const ProtectedRoute = ({ 
  allowedRoles, 
  children, 
  showUnauthorizedPage = false 
}: ProtectedRouteProps) => {
  const { isAuthenticated, isLoading, profile } = useAuth();
  const { memberships, isReady: workspaceReady } = useWorkspaceContext();
  const location = useLocation();

  // Show loading state while we're determining authentication
  if (isLoading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-background">
        <div className="flex flex-col items-center space-y-4">
          <Loader className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Checking permissions...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const intended = `${location.pathname}${location.search}`;
    return (
      <Navigate to={buildLoginPathWithReturnTo(intended)} replace />
    );
  }

  const role = profile?.role?.toLowerCase();
  const allowedByJwt = roleIsAllowed(role, allowedRoles);
  const allowedByMembership =
    workspaceReady &&
    roleIsAllowedViaMemberships(memberships, allowedRoles);
  const allowed = allowedByJwt || allowedByMembership;

  if (!allowedByJwt && !workspaceReady) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-background">
        <div className="flex flex-col items-center space-y-4">
          <Loader className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Checking permissions...</p>
        </div>
      </div>
    );
  }

  // Check if user is authorized for this route
  if (!profile || !allowed) {
    // Either show unauthorized page or redirect to appropriate dashboard
    if (showUnauthorizedPage) {
      return <UnauthorizedPage />;
    } else {
      const fallback = getDashboardRouteByRole(profile?.role);
      console.log(`User with role ${profile?.role} not authorized. Redirecting to ${fallback}`);
      return <Navigate to={fallback} replace />;
    }
  }

  // User is authenticated and authorized
  return <>{children}</>;
};

export default ProtectedRoute;
