import type { ComponentType } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Bell,
  Building2,
  ClipboardList,
  CreditCard,
  FileSearch,
  Handshake,
  Home,
  Pill,
  RefreshCw,
  Settings,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  isActive?: (pathname: string) => boolean;
};

const PLATFORM_ITEMS: NavItem[] = [
  {
    to: "/superadmin/dashboard",
    label: "Dashboard",
    icon: Home,
    isActive: (p) => p === "/superadmin/dashboard",
  },
  {
    to: "/superadmin/profile?tab=personal",
    label: "Profile",
    icon: User,
    isActive: (p) => p.startsWith("/superadmin/profile"),
  },
  {
    to: "/superadmin/settings",
    label: "Settings",
    icon: Settings,
    isActive: (p) => p === "/superadmin/settings",
  },
  {
    to: "/superadmin/notifications",
    label: "Notifications",
    icon: Bell,
    isActive: (p) => p === "/superadmin/notifications",
  },
  {
    to: "/superadmin/billing",
    label: "Billing",
    icon: CreditCard,
    isActive: (p) => p === "/superadmin/billing",
  },
];

const ADMIN_ITEMS: NavItem[] = [
  {
    to: "/admin-settings",
    label: "Admin settings",
    icon: Settings,
    isActive: (p) => p === "/admin-settings",
  },
  {
    to: "/superadmin/supplier-applications",
    label: "Supplier applications",
    icon: Handshake,
    isActive: (p) => p.startsWith("/superadmin/supplier-applications"),
  },
  {
    to: "/superadmin/tenants",
    label: "Tenant management",
    icon: Building2,
    isActive: (p) => p === "/superadmin/tenants",
  },
  {
    to: "/superadmin/medication-imports",
    label: "Medication imports",
    icon: Pill,
    isActive: (p) => p.startsWith("/superadmin/medication-imports"),
  },
  {
    to: "/superadmin/legacy-clinical",
    label: "Legacy clinical review",
    icon: FileSearch,
    isActive: (p) => p === "/superadmin/legacy-clinical",
  },
  {
    to: "/superadmin/rotation-queue",
    label: "Rotation queue",
    icon: RefreshCw,
    isActive: (p) => p === "/superadmin/rotation-queue",
  },
  {
    to: "/deno-backend",
    label: "Backend management",
    icon: ClipboardList,
    isActive: (p) => p === "/deno-backend",
  },
];

function NavLink({ item }: { item: NavItem }) {
  const { pathname } = useLocation();
  const active = item.isActive?.(pathname) ?? pathname === item.to.split("?")[0];
  const Icon = item.icon;

  return (
    <Link
      to={item.to}
      className={cn(
        "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{item.label}</span>
    </Link>
  );
}

function NavGroup({ label, items }: { label: string; items: NavItem[] }) {
  return (
    <div className="space-y-1">
      <p className="px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <nav className="flex flex-col gap-0.5">
        {items.map((item) => (
          <NavLink key={item.to} item={item} />
        ))}
      </nav>
    </div>
  );
}

export function SuperAdminPlatformSection() {
  return (
    <div className="space-y-6">
      <NavGroup label="Platform" items={PLATFORM_ITEMS} />
      <NavGroup label="Admin" items={ADMIN_ITEMS} />
    </div>
  );
}
