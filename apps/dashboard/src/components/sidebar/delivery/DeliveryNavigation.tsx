import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ClipboardList, Home, Settings, Users, Wallet } from "lucide-react";
import { useSidebarNavigation } from "../hooks/useSidebarNavigation";
import SidebarSection from "../SidebarSection";
import SidebarLink from "../SidebarLink";
import SidebarCollapsibleItem from "../SidebarCollapsibleItem";
import SidebarSubItem from "../SidebarSubItem";
import {
  DELIVERY_OPERATIONAL_NAV,
  DELIVERY_ORDERS_HOME,
  deliveryOperationalNavItemForPath,
  isDeliveryOperationalPath,
} from "@/lib/navigation/deliveryOperationalNav";
import { isDeliveryLikeRole } from "@/utils/auth/professionalRoles";

const DeliveryNavigation = ({
  roleForNav,
}: {
  roleForNav: string;
}) => {
  const location = useLocation();
  const navRole =
    roleForNav && isDeliveryLikeRole(roleForNav) ? roleForNav : "delivery_courier";
  const { navigateToLink, isLinkActive } = useSidebarNavigation(navRole);

  const [isOperationsOpen, setIsOperationsOpen] = useState(false);
  const activeOps = deliveryOperationalNavItemForPath(
    location.pathname,
    location.search,
  );
  const opsActive = activeOps !== null || isDeliveryOperationalPath(location.pathname);

  const showDrivers =
    navRole === "delivery_admin" || navRole === "delivery_dispatcher";

  const showPayoutSetup = navRole === "delivery_admin";

  useEffect(() => {
    if (opsActive) setIsOperationsOpen(true);
  }, [opsActive]);

  return (
    <>
      <SidebarSection title="PLATFORM">
        <SidebarLink
          icon={<Home className="h-4 w-4" />}
          label="Deliveries home"
          onClick={() => navigateToLink(DELIVERY_ORDERS_HOME)}
          active={
            location.pathname === "/delivery/orders" && !location.search
          }
        />

        {showDrivers ? (
          <SidebarLink
            icon={<Users className="h-4 w-4" />}
            label="Drivers"
            onClick={() => navigateToLink("/delivery/drivers")}
            active={location.pathname.startsWith("/delivery/drivers")}
          />
        ) : null}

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
      </SidebarSection>

      <div className="mt-8">
        <SidebarSection title="SETTINGS">
          {showPayoutSetup ? (
            <SidebarLink
              icon={<Wallet className="h-4 w-4" />}
              label="Payout setup"
              onClick={() => navigateToLink("/delivery/settings/payout-setup")}
              active={location.pathname === "/delivery/settings/payout-setup"}
            />
          ) : null}
          <SidebarLink
            icon={<Settings className="h-4 w-4" />}
            label="Account"
            onClick={() => navigateToLink("/account")}
            active={location.pathname === "/account"}
          />
        </SidebarSection>
      </div>
    </>
  );
};

export default DeliveryNavigation;
