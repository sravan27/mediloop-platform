import type { LucideIcon } from "lucide-react";
import { ClipboardList, ScanLine, Truck, Users } from "lucide-react";

export type DeliveryOperationalNavItem = {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  queue?: string;
};

export const DELIVERY_OPERATIONAL_NAV: DeliveryOperationalNavItem[] = [
  {
    id: "orders",
    label: "Deliveries",
    path: "/delivery/orders",
    icon: Truck,
  },
  {
    id: "ready",
    label: "Ready for pickup",
    path: "/delivery/orders?queue=ready_for_pickup",
    icon: ClipboardList,
    queue: "ready_for_pickup",
  },
  {
    id: "scan",
    label: "QR scan",
    path: "/delivery/scan",
    icon: ScanLine,
  },
];

export function isDeliveryOperationalPath(pathname: string): boolean {
  return pathname === "/delivery/orders" ||
    pathname.startsWith("/delivery/orders/") ||
    pathname === "/delivery/drivers" ||
    pathname.startsWith("/delivery/drivers/") ||
    pathname === "/delivery/scan";
}

export function deliveryOperationalNavItemForPath(
  pathname: string,
  search: string,
): DeliveryOperationalNavItem | null {
  if (pathname.startsWith("/delivery/orders/")) {
    return DELIVERY_OPERATIONAL_NAV[0];
  }
  if (pathname === "/delivery/drivers" || pathname.startsWith("/delivery/drivers/")) {
    return DELIVERY_OPERATIONAL_NAV.find((i) => i.id === "drivers") ?? null;
  }
  if (pathname === "/delivery/scan") {
    return DELIVERY_OPERATIONAL_NAV.find((i) => i.id === "scan") ?? null;
  }
  if (pathname === "/delivery/orders") {
    const queue = new URLSearchParams(search).get("queue");
    if (queue === "ready_for_pickup") {
      return DELIVERY_OPERATIONAL_NAV.find((i) => i.id === "ready") ?? null;
    }
    return DELIVERY_OPERATIONAL_NAV[0];
  }
  return null;
}

export const DELIVERY_QUEUE_FILTERS = [
  { value: "all", label: "All" },
  { value: "ready_for_pickup", label: "Ready for pickup" },
  { value: "assigned", label: "Assigned" },
  { value: "in_transit", label: "In transit" },
  { value: "completed", label: "Completed" },
] as const;
