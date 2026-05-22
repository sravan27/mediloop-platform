/**
 * Prescriber workspace routes (/prescriptions, /doctor/refill-requests, …)
 * mounted outside /dashboard but inside the same unified shell as the pharmacy dashboard.
 */

import { Outlet } from "react-router-dom";
import UnifiedLayoutTemplate from "@/components/layout/UnifiedLayoutTemplate";
import { MessagesAboutProvider } from "@/contexts/MessagesAboutContext";

export default function ProfessionalWorkspaceShellLayout() {
  return (
    <MessagesAboutProvider>
      <UnifiedLayoutTemplate>
        <Outlet />
      </UnifiedLayoutTemplate>
    </MessagesAboutProvider>
  );
}
