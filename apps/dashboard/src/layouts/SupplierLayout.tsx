/**
 * Minimal layout for B2B supplier portal routes (Track A P3+).
 */

import { Link, Outlet, useLocation } from "react-router-dom";
import { useAutoSupplierOperationalWorkspace } from "@/hooks/auth/useAutoSupplierOperationalWorkspace";
import { useAuth } from "@/hooks/auth/useAuth";
import { BarChart3, Boxes, KeyRound, LogOut, Megaphone, Package, Store, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSidebarLogout } from "@/components/sidebar/hooks/useSidebarLogout";
import { useWorkspaceContext } from "@/providers/WorkspaceContextProvider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const BASE_NAV = [
  { to: "/supplier/orders", label: "Orders", icon: Package },
  { to: "/supplier/products", label: "Catalog", icon: Boxes },
  { to: "/supplier/marketplace", label: "Marketplace", icon: Store },
  { to: "/supplier/marketplace/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/supplier/marketplace/advertising", label: "Advertising", icon: Megaphone },
  { to: "/supplier/catalog/import", label: "Import", icon: Boxes },
  { to: "/supplier/settings/api-keys", label: "API keys", icon: KeyRound },
] as const;

const PAYOUT_NAV = {
  to: "/supplier/settings/payout-setup",
  label: "Payout setup",
  icon: Wallet,
} as const;

export default function SupplierLayout() {
  useAutoSupplierOperationalWorkspace();
  const location = useLocation();
  const { userRole } = useAuth();
  const { handleLogout } = useSidebarLogout();
  const { activeMembership } = useWorkspaceContext();
  const workspaceName = activeMembership?.tenant?.name;
  const canManagePayouts =
    userRole === "supplier_admin" || userRole === "supplier_owner";
  const nav = canManagePayouts ? [...BASE_NAV, PAYOUT_NAV] : [...BASE_NAV];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <span className="font-semibold text-foreground">Supplier portal</span>
          {workspaceName ? (
            <span
              className="text-sm text-muted-foreground"
              data-testid="supplier-workspace-name"
            >
              {workspaceName}
            </span>
          ) : null}
          <nav className="flex gap-1">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm",
                    active
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <span className="text-xs text-muted-foreground">
            B2B catalogue · marketplace publishing for eligible products
          </span>
          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  data-testid="supplier-user-menu"
                >
                  Account
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {workspaceName ? (
                  <>
                    <DropdownMenuLabel className="font-normal">
                      <span className="text-xs text-muted-foreground">
                        Workspace
                      </span>
                      <p className="text-sm font-medium text-foreground">
                        {workspaceName}
                      </p>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                <DropdownMenuItem
                  onClick={() => void handleLogout()}
                  data-testid="supplier-logout"
                >
                  <LogOut className="mr-2 h-4 w-4" aria-hidden />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

