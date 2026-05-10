import React from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import { useProfessionalPatientDashboardToggle } from "@/hooks/dashboard/useProfessionalPatientDashboardToggle";
import { cn } from "@/lib/utils";

/**
 * Single control for professionals to switch between role workspace and patient
 * (Personal Health) dashboard — matches messages demo: violet pill + compose shadow.
 */
const ProfessionalDashboardModeToggle: React.FC = () => {
  const { userRole } = useAuth();
  const { showToggle, label, toggle } =
    useProfessionalPatientDashboardToggle(userRole);

  if (!showToggle) return null;

  return (
    <button
      type="button"
      className={cn(
        "flex h-11 w-full items-center justify-center rounded-2xl bg-violet-700 px-4 text-center text-sm font-semibold text-white shadow-[0_14px_32px_rgba(91,33,255,0.28)] transition-colors hover:bg-violet-800",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50 focus-visible:ring-offset-2",
      )}
      onClick={() => toggle()}
    >
      <span className="min-w-0 leading-tight">{label}</span>
    </button>
  );
};

export default ProfessionalDashboardModeToggle;
