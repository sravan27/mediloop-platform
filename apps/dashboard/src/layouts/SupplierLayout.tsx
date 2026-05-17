/**
 * Minimal layout for B2B supplier portal routes (Track A P3).
 */

import { Link, Outlet } from "react-router-dom";
import { Package } from "lucide-react";

export default function SupplierLayout() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <Link
            to="/supplier/orders"
            className="flex items-center gap-2 font-semibold text-foreground"
          >
            <Package className="h-5 w-5 text-primary" aria-hidden />
            Supplier orders
          </Link>
          <span className="text-xs text-muted-foreground">
            B2B wholesaler portal
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
