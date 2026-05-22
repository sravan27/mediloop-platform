/**
 * Pharmacy B2B operational routes — unified header, sidebar, and right drawer.
 * Child routes render in the main content area only (no nested PharmacistLayout).
 */

import { Outlet } from "react-router-dom";
import UnifiedLayoutTemplate from "@/components/layout/UnifiedLayoutTemplate";
import { MessagesAboutProvider } from "@/contexts/MessagesAboutContext";
import { useAutoPharmacyOperationalWorkspace } from "@/hooks/auth/useAutoPharmacyOperationalWorkspace";

export default function PharmacyOperationalShellLayout() {
  useAutoPharmacyOperationalWorkspace();

  return (
    <MessagesAboutProvider>
      <UnifiedLayoutTemplate>
        <Outlet />
      </UnifiedLayoutTemplate>
    </MessagesAboutProvider>
  );
}
