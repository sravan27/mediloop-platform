import React from "react";
import { Outlet } from "react-router-dom";
import { TeleconsultationShellProvider } from "@/components/teleconsultation/TeleconsultationShellContext";
import TeleconsultationShellOverlays from "@/components/teleconsultation/shell/TeleconsultationShellOverlays";

/**
 * Authenticated shell scope: keeps teleconsultation workspace state and floating mini-call
 * mounted across `/dashboard` and `/teleconsultation/workspace/:id`.
 */
const AuthenticatedTeleconsultationShellLayout: React.FC = () => {
  return (
    <TeleconsultationShellProvider>
      <Outlet />
      <TeleconsultationShellOverlays />
    </TeleconsultationShellProvider>
  );
};

export default AuthenticatedTeleconsultationShellLayout;
