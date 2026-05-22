/**
 * Delivery partner operational routes — unified header, sidebar, and right drawer.
 */

import { Outlet } from "react-router-dom";
import UnifiedLayoutTemplate from "@/components/layout/UnifiedLayoutTemplate";
import { useAutoDeliveryOperationalWorkspace } from "@/hooks/auth/useAutoDeliveryOperationalWorkspace";

export default function DeliveryOperationalShellLayout() {
  useAutoDeliveryOperationalWorkspace();

  return (
    <UnifiedLayoutTemplate>
      <Outlet />
    </UnifiedLayoutTemplate>
  );
}
