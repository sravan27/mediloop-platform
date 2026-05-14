
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";

const ProtectedDoctorDashboard = () => {
  const { userRole, isLoading, profile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoading) return;
    navigate(
      getDashboardRouteByRole(userRole, profile?.dashboard_route ?? null),
      { replace: true },
    );
  }, [userRole, isLoading, navigate, profile?.dashboard_route]);

  return null;
};

export default ProtectedDoctorDashboard;
