
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";

const ProtectedPharmacyDashboard = () => {
  const { userRole, isLoading, profile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoading) return;
    navigate(
      getDashboardRouteByRole(userRole, profile?.dashboard_route ?? null),
      { replace: true },
    );
  }, [isLoading, navigate, userRole, profile?.dashboard_route]);

  return null;
};

export default ProtectedPharmacyDashboard;
