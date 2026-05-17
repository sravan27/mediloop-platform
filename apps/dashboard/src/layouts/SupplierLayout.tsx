/**
 * Minimal layout for B2B supplier portal routes (Track A P3+).
 */

import { Link, Outlet, useLocation } from "react-router-dom";
import { Package, Boxes } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/supplier/orders", label: "Orders", icon: Package },
  { to: "/supplier/products", label: "Catalogue", icon: Boxes },
] as const;

export default function SupplierLayout() {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <span className="font-semibold text-foreground">Supplier portal</span>
          <nav className="flex gap-1">
            {NAV.map((item) => {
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
            B2B only — not public marketplace
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
