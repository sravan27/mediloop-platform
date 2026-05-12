import { useCallback, useMemo } from "react";
import {
  useNavigate,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import { setPreferredDashboardMode } from "@/utils/dashboard/dashboardMode";

/**
 * Toggle between professional workspace and patient marketplace (`/dashboard?mode=patient`)
 * — same intent as the removed main-area badge row.
 */
export function useProfessionalPatientDashboardToggle(
  userRole: string | null,
) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const pathname = location.pathname;
  const onCanonicalDashboard = pathname === "/dashboard";
  const patientModeParam = searchParams.get("mode") === "patient";

  const isPatientDashboardSurface =
    onCanonicalDashboard && patientModeParam;

  const showToggle = useMemo(() => {
    const r = (userRole || "").toLowerCase();
    return r === "doctor" || r === "pharmacist";
  }, [userRole]);

  const toggle = useCallback(() => {
    const role = (userRole || "").toLowerCase();
    if (role !== "doctor" && role !== "pharmacist") return;

    const nextPatientMode = !patientModeParam;

    if (onCanonicalDashboard) {
      const next = new URLSearchParams(searchParams);
      if (patientModeParam) {
        next.delete("mode");
      } else {
        next.set("mode", "patient");
        if (!next.get("view")) {
          next.set("view", "home");
        }
      }
      setPreferredDashboardMode(role, nextPatientMode ? "patient" : "role");
      setSearchParams(next, { replace: true });
      return;
    }

    if (nextPatientMode) {
      setPreferredDashboardMode(role, "patient");
      navigate("/dashboard?view=home&mode=patient", { replace: false });
    } else {
      setPreferredDashboardMode(role, "role");
      if (role === "doctor") {
        navigate("/doctor/doctor-dashboard", { replace: false });
      } else {
        navigate("/dashboard?view=pharmacy&section=dashboard", { replace: false });
      }
    }
  }, [
    userRole,
    onCanonicalDashboard,
    patientModeParam,
    searchParams,
    setSearchParams,
    navigate,
  ]);

  const label = isPatientDashboardSurface
    ? "Switch to Pro Dashboard"
    : "Switch to Personal Health";

  return {
    isPatientDashboardSurface,
    label,
    toggle,
    showToggle,
  };
}
