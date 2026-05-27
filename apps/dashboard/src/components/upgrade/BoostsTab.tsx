
import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Mail } from "lucide-react";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  formatBillingPeriod,
  formatBoostPrice,
  labelBadgeVariant,
  listBoostProducts,
  type BoostProductDto,
} from "@/services/boostProductsApi";
import {
  isDoctorLikeRole,
  isPharmacistLikeRole,
  isSupplierLikeRole,
} from "@/utils/auth/professionalRoles";

const GROUP_ORDER: Array<{ id: string; title: string; ownerType: BoostProductDto["ownerType"] }> = [
  { id: "pharmacy", title: "Pharmacy boosts", ownerType: "pharmacy" },
  { id: "supplier", title: "Supplier boosts", ownerType: "supplier" },
  { id: "marketplace", title: "Marketplace product boosts", ownerType: "platform" },
];

function labelDisplay(label: BoostProductDto["label"]): string {
  if (label === "sponsored") return "Sponsored";
  if (label === "featured") return "Featured";
  return "Promoted";
}

export function BoostsTab() {
  const { profile } = useAuth();
  const isPharmacist = isPharmacistLikeRole(profile?.role);
  const isSupplier = isSupplierLikeRole(profile?.role);
  const isDoctor = isDoctorLikeRole(profile?.role);

  const { data: products = [], isLoading, isError } = useQuery({
    queryKey: ["boost-products"],
    queryFn: () => listBoostProducts(),
  });

  const grouped = useMemo(() => {
    const map = new Map<string, BoostProductDto[]>();
    for (const g of GROUP_ORDER) map.set(g.id, []);
    for (const p of products) {
      const group = GROUP_ORDER.find((g) => g.ownerType === p.ownerType);
      if (group) map.get(group.id)!.push(p);
    }
    return GROUP_ORDER.map((g) => ({ ...g, items: map.get(g.id) ?? [] }));
  }, [products]);

  const visibleGroups = grouped.filter((g) => {
    if (isDoctor) return false;
    if (isPharmacist) return g.id === "pharmacy" || g.id === "marketplace";
    if (isSupplier) return g.id === "supplier";
    return g.items.length > 0;
  });

  if (isDoctor) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Visibility boosts</CardTitle>
          <CardDescription>
            Doctor profile visibility products are not available for purchase yet. Mediloop does not
            offer pay-to-rank clinical placement.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (isLoading) {
    return <p className="text-muted-foreground text-sm">Loading boost catalog…</p>;
  }

  if (isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load boosts</CardTitle>
          <CardDescription>
            The boost catalog is temporarily unavailable. Please try again later or contact Mediloop.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted-foreground">
        Boosts improve visibility within eligible results only. They never override compliance,
        availability, geography, or safety rules. Sponsored and Featured labels are shown where
        applicable.
      </p>

      {visibleGroups.map((group) => (
        <section key={group.id} className="space-y-4">
          <h3 className="text-lg font-semibold">{group.title}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {group.items.map((product) => (
              <Card key={product.key}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base">{product.name}</CardTitle>
                    <Badge variant={labelBadgeVariant(product.label)}>
                      {labelDisplay(product.label)}
                    </Badge>
                  </div>
                  <CardDescription>{product.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="text-sm">
                    <span className="font-medium">
                      {formatBoostPrice(product.priceCents, product.currency)}
                    </span>
                    <span className="text-muted-foreground">
                      {" "}
                      {formatBillingPeriod(product.billingPeriod, product.durationDays)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled
                    title="Activation and billing coming soon"
                  >
                    Activation coming soon
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full text-muted-foreground"
                    asChild
                  >
                    <a href="mailto:support@mediloop.com?subject=Boost%20product%20inquiry">
                      <Mail className="h-4 w-4 mr-2 inline" />
                      Contact Mediloop
                    </a>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          {group.items.length === 0 && (
            <p className="text-sm text-muted-foreground">No products in this group.</p>
          )}
        </section>
      ))}
    </div>
  );
}
