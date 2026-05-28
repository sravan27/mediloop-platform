/**
 * Pharmacy supplier discovery — finder foundation (ordering not enabled).
 */

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { usePharmacyWorkspaceQueryScope } from "@/hooks/auth/useAutoPharmacyOperationalWorkspace";
import { SupplierFinderCard } from "@/components/pharmacy/supplier-finder/SupplierFinderCard";
import { SupplierFinderFilters } from "@/components/pharmacy/supplier-finder/SupplierFinderFilters";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  fetchSupplierDiscover,
  type SupplierDiscoverFilters,
} from "@/services/supplierDiscoverApi";

function FindSuppliersContent() {
  const [filters, setFilters] = React.useState<SupplierDiscoverFilters>({});

  const { data, isLoading, error } = useQuery({
    queryKey: ["supplier-discover", filters],
    queryFn: () => fetchSupplierDiscover(filters),
  });

  if (isLoading) {
    return <LoadingPanel title="Loading suppliers…" />;
  }

  if (error) {
    return (
      <ErrorPanel
        title="Could not load suppliers"
        message={error instanceof Error ? error.message : "Unknown error"}
      />
    );
  }

  const suppliers = data?.suppliers ?? [];
  const featured = data?.featuredSuppliers ?? [];

  return (
    <div className="container max-w-6xl py-8 space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Find suppliers</h1>
        <p className="text-muted-foreground max-w-2xl">
          Discover approved B2B wholesalers, browse their procurement catalogues,
          and place supplier orders from Supplier orders (no payment or invoicing yet).
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
        <SupplierFinderFilters
          categories={data?.categories ?? []}
          filters={filters}
          onChange={setFilters}
        />

        <div className="space-y-8">
          {featured.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-lg font-medium">Featured suppliers</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {featured.map((s) => (
                  <SupplierFinderCard key={`featured-${s.supplierId}`} supplier={s} />
                ))}
              </div>
            </section>
          ) : null}

          <section className="space-y-3">
            <h2 className="text-lg font-medium">All suppliers</h2>
            {suppliers.length === 0 ? (
              <EmptyState
                title="No suppliers match your filters"
                description="Try clearing filters or broadening your search."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {suppliers.map((s) => (
                  <SupplierFinderCard key={s.supplierId} supplier={s} />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default function FindSuppliersPage() {
  const api = usePharmacyOperationalApi();
  usePharmacyWorkspaceQueryScope();

  if (api.bootstrapping || api.needsPharmacyWorkspace) {
    return <LoadingPanel title="Preparing pharmacy workspace…" />;
  }

  return (
    <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}>
      <FindSuppliersContent />
    </ProtectedRoute>
  );
}
