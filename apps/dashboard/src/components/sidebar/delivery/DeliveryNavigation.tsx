import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { isDeliveryLikeRole } from "@/utils/auth/professionalRoles";
import { ClipboardList, ScanLine, Truck } from "lucide-react";
import { useSidebarNavigation } from "../hooks/useSidebarNavigation";
import SidebarSection from "../SidebarSection";
import SidebarLink from "../SidebarLink";
import SidebarCollapsibleItem from "../SidebarCollapsibleItem";
import SidebarSubItem from "../SidebarSubItem";
import {
  DELIVERY_OPERATIONAL_NAV,
  deliveryOperationalNavItemForPath,
  isDeliveryOperationalPath,
} from "@/lib/navigation/deliveryOperationalNav";

const DeliveryNavigation = () => {
  const location = useLocation();
  const { userRole } = useAuth();
  const navRole =
    userRole && isDeliveryLikeRole(userRole) ? userRole : "delivery_courier";
  const { navigateToLink, isLinkActive } = useSidebarNavigation(navRole);

  const [isOperationsOpen, setIsOperationsOpen] = useState(false);
  const activeOps = deliveryOperationalNavItemForPath(
    location.pathname,
    location.search,
  );
  const opsActive = activeOps !== null || isDeliveryOperationalPath(location.pathname);

  useEffect(() => {
    if (opsActive) setIsOperationsOpen(true);
  }, [opsActive]);

  return (
    <>
      <SidebarSection title="DELIVERY">
        <SidebarLink
          icon={<Truck className="h-4 w-4" />}
          label="All deliveries"
          onClick={() => navigateToLink("/delivery/orders")}
          active={
            location.pathname === "/delivery/orders" && !location.search
          }
        />

        <SidebarCollapsibleItem
          icon={<ClipboardList className="h-4 w-4" />}
          label="Operations"
          isOpen={isOperationsOpen}
          isActive={opsActive}
          onOpenChange={setIsOperationsOpen}
        >
          {DELIVERY_OPERATIONAL_NAV.map((item) => (
            <SidebarSubItem
              key={item.id}
              icon={<item.icon className="h-4 w-4" />}
              label={item.label}
              isActive={
                item.path.includes("?")
                  ? location.pathname + location.search === item.path
                  : isLinkActive(item.path)
              }
              onClick={() => {
                setIsOperationsOpen(true);
                navigateToLink(item.path);
              }}
            />
          ))}
        </SidebarCollapsibleItem>

        <SidebarLink
          icon={<ScanLine className="h-4 w-4" />}
          label="QR scan tool"
          onClick={() => navigateToLink("/delivery/scan")}
          active={location.pathname === "/delivery/scan"}
        />
      </SidebarSection>
    </>
  );
};

export default DeliveryNavigation;
