
import { useAuth } from "@/hooks/auth/useAuth";

import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";

import { useEffectiveWorkspaceRole } from "@/hooks/auth/useEffectiveWorkspaceRole";

import { Navigate, useLocation } from "react-router-dom";

import {
  buildLoginPathWithReturnTo,
  buildSupplierPortalLoginPath,
  isSupplierPortalPath,
  SUPPLIER_ACCESS_DENIED_PATH,
} from "@/lib/auth/resolvePostLoginPath";

import { ReactNode } from "react";

import { Loader } from "lucide-react";

import { pickSupplierWorkspace } from "@/lib/activeContext";

import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";

import UnauthorizedPage from "@/pages/UnauthorizedPage";

import {

  roleIsAllowed,

  roleIsAllowedViaMemberships,

} from "@/utils/auth/roleGuards";

function isGatedSupplierPortalRoute(
  pathname: string,
  requiresRoleGate: boolean,
): boolean {
  return (
    requiresRoleGate &&
    isSupplierPortalPath(pathname) &&
    pathname !== SUPPLIER_ACCESS_DENIED_PATH
  );
}



interface ProtectedRouteProps {

  /** When omitted, any authenticated user may access the route. */

  allowedRoles?: string[];

  children: ReactNode;

  showUnauthorizedPage?: boolean;

}



const ProtectedRoute = ({

  allowedRoles,

  children,

  showUnauthorizedPage = false,

}: ProtectedRouteProps) => {

  const { isAuthenticated, isLoading, profile } = useAuth();

  const { memberships, isReady: workspaceReady } = useWorkspaceContext();

  const { role: effectiveRole } = useEffectiveWorkspaceRole();

  const location = useLocation();



  const requiresRoleGate = Boolean(allowedRoles?.length);

  const gatedSupplierPortal = isGatedSupplierPortalRoute(
    location.pathname,
    requiresRoleGate,
  );

  const roleForGate =

    (effectiveRole || profile?.role || "").trim().toLowerCase() || null;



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

    const loginPath = isSupplierPortalPath(location.pathname)
      ? buildSupplierPortalLoginPath(intended)
      : buildLoginPathWithReturnTo(intended);
    return <Navigate to={loginPath} replace />;

  }



  const allowedByJwt = requiresRoleGate

    ? roleIsAllowed(roleForGate, allowedRoles!)

    : true;

  const allowedByMembership =

    requiresRoleGate &&

    workspaceReady &&

    roleIsAllowedViaMemberships(memberships, allowedRoles!);

  let allowed = allowedByJwt || allowedByMembership;

  if (gatedSupplierPortal) {
    if (!workspaceReady) {
      return (
        <div className="h-screen w-full flex items-center justify-center bg-background">
          <div className="flex flex-col items-center space-y-4">
            <Loader className="h-8 w-8 animate-spin text-primary" />
            <p className="text-muted-foreground">Checking permissions...</p>
          </div>
        </div>
      );
    }
    allowed = pickSupplierWorkspace(memberships) !== null;
  }



  if (requiresRoleGate && !gatedSupplierPortal && !allowedByJwt && !workspaceReady) {

    return (

      <div className="h-screen w-full flex items-center justify-center bg-background">

        <div className="flex flex-col items-center space-y-4">

          <Loader className="h-8 w-8 animate-spin text-primary" />

          <p className="text-muted-foreground">Checking permissions...</p>

        </div>

      </div>

    );

  }



  if (requiresRoleGate && (!profile || !allowed)) {

    if (showUnauthorizedPage) {

      return <UnauthorizedPage />;

    }

    if (isSupplierPortalPath(location.pathname)) {

      return <Navigate to={SUPPLIER_ACCESS_DENIED_PATH} replace />;

    }

    const fallback = getDashboardRouteByRole(roleForGate ?? profile?.role);

    if (import.meta.env.DEV) {

      console.warn(

        `[ProtectedRoute] role "${roleForGate ?? profile?.role}" not in allowed set — redirecting to ${fallback}`,

      );

    }

    return <Navigate to={fallback} replace />;

  }



  return <>{children}</>;

};



export default ProtectedRoute;

