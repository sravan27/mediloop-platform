/**
 * Delivery partner operational routes — unified header, sidebar, and right drawer.
 */

import { Outlet } from "react-router-dom";
import UnifiedLayoutTemplate from "@/components/layout/UnifiedLayoutTemplate";
import { DeliveryPolicyBanner } from "@/components/delivery/DeliveryPolicyBanner";
import { useAutoDeliveryOperationalWorkspace } from "@/hooks/auth/useAutoDeliveryOperationalWorkspace";

export default function DeliveryOperationalShellLayout() {
  useAutoDeliveryOperationalWorkspace();

  return (
    <UnifiedLayoutTemplate>
      <div className="mb-4 px-1">
        <DeliveryPolicyBanner />
      </div>
      <Outlet />
    </UnifiedLayoutTemplate>
  );
}
